package expo.modules.ainative

import android.annotation.SuppressLint
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.os.Process
import android.os.SystemClock
import com.k2fsa.sherpa.onnx.GeneratedAudio
import com.k2fsa.sherpa.onnx.GenerationConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsSupertonicModelConfig
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.abs
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext

private const val MICROPHONE_RATE = 16_000

/** With fewer steps the first word of a sentence can go missing. */
private const val SPEECH_STEPS = 5
private const val SILENCE_LEVEL = 0.01f
private const val EARLY_MS = 80

/**
 * Turns speech into text and text into speech, all on the phone. Audio stays in
 * memory. Each model has its own thread, so releasing it waits for its work.
 */
class SpeechEngine(private val audio: AudioManager) {
  private val listening = Executors.newSingleThreadExecutor().asCoroutineDispatcher()

  /**
   * The text model is often writing at the same time, so it also waits, with
   * TextPause. The threads of the library inherit this priority.
   */
  private val speaking = Executors.newSingleThreadExecutor { work ->
    Thread {
      Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
      work.run()
    }
  }.asCoroutineDispatcher()
  private val playing = Executors.newSingleThreadExecutor().asCoroutineDispatcher()

  private var recognizer: OfflineRecognizer? = null
  private var voice: OfflineTts? = null
  private var output: SpeechOutput? = null

  private val sounds = ConcurrentHashMap<Int, GeneratedAudio>()

  /** Said many times, so neither a stop nor playing them takes them away. */
  private val kept = ConcurrentHashMap<Int, GeneratedAudio>()
  private val nextSound = AtomicInteger(1)

  /** Changes on every stop, so work that began before it is thrown away. */
  private val stops = AtomicInteger(0)

  /** The sound waits where it is, for as long as this is true. */
  @Volatile var isHeld = false

  @Volatile private var focusLost = false
  private var hasFocus = false
  private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    .setAudioAttributes(speechAttributes())
    .setWillPauseWhenDucked(true)
    .setOnAudioFocusChangeListener { change -> if (change < 0) focusLost = true }
    .build()

  suspend fun loadListening(directory: String, threads: Int) = withContext(listening) {
    recognizer?.release()
    recognizer = null
    val config = OfflineRecognizerConfig()
    config.modelConfig.apply {
      transducer = OfflineTransducerModelConfig(
        encoder = path(directory, "encoder.int8.onnx"),
        decoder = path(directory, "decoder.int8.onnx"),
        joiner = path(directory, "joiner.int8.onnx"),
      )
      tokens = path(directory, "tokens.txt")
      modelType = "nemo_transducer"
      numThreads = threads
    }
    recognizer = OfflineRecognizer(null, config)
  }

  suspend fun loadSpeaking(directory: String, threads: Int) = withContext(speaking) {
    voice?.release()
    voice = null
    val config = OfflineTtsConfig()
    config.model.apply {
      supertonic = OfflineTtsSupertonicModelConfig(
        durationPredictor = path(directory, "duration_predictor.int8.onnx"),
        textEncoder = path(directory, "text_encoder.int8.onnx"),
        vectorEstimator = path(directory, "vector_estimator.int8.onnx"),
        vocoder = path(directory, "vocoder.int8.onnx"),
        ttsJson = path(directory, "tts.json"),
        unicodeIndexer = path(directory, "unicode_indexer.bin"),
        voiceStyle = path(directory, "voice.bin"),
      )
      numThreads = threads
    }
    voice = OfflineTts(null, config)
  }

  /** Takes 16-bit mono audio at 16 kHz. */
  suspend fun transcribe(pcm: ByteArray): String = withContext(listening) {
    val model = checkNotNull(recognizer) { "The listening model is not loaded" }
    val stream = model.createStream()
    try {
      stream.acceptWaveform(toSamples(pcm), MICROPHONE_RATE)
      model.decode(stream)
      model.getResult(stream).text
    } finally {
      stream.release()
    }
  }

  /** Returns what `play` needs, or null when speech was stopped meanwhile. */
  suspend fun synthesize(text: String, speaker: Int, keep: Boolean): Int? {
    val asked = stops.get()
    return withContext(speaking) {
      if (stops.get() != asked) return@withContext null
      val model = checkNotNull(voice) { "The speaking model is not loaded" }
      val config = GenerationConfig(
        silenceScale = 0.2f,
        speed = 1f,
        sid = speaker,
        numSteps = SPEECH_STEPS,
        extra = mapOf("lang" to "pt"),
      )
      val sound = TextPause.during { model.generateWithConfig(text, config) }
      check(sound.samples.isNotEmpty()) { "No sound was generated" }
      if (stops.get() != asked) return@withContext null
      val samples = withoutEdges(sound.samples, sound.sampleRate, text)
      val into = if (keep) kept else sounds
      nextSound.getAndIncrement().also { into[it] = GeneratedAudio(samples, sound.sampleRate) }
    }
  }

  fun dropSound(id: Int) {
    sounds.remove(id)
  }

  /**
   * Resolves when the sound ends or is stopped. `startMs` is how long it took to
   * begin, and `lostAudio` is true when another app took the audio. Only the
   * first sentence of an answer may take it back. `onStart` is called when the
   * sound begins, with how long the words last.
   */
  suspend fun play(id: Int, isFirst: Boolean, onStart: (Double) -> Unit): Map<String, Any?> {
    val asked = stops.get()
    return withContext(playing) {
      val sound = kept[id] ?: sounds.remove(id)
      if (sound == null || stops.get() != asked) return@withContext outcome(null, false)
      if (!takeFocus(isFirst)) return@withContext outcome(null, true)
      val mayPlay = { stops.get() == asked && !focusLost }
      if (isFirst || output?.rate != sound.sampleRate) closeOutput()
      val speaker = output ?: SpeechOutput(sound.sampleRate).also { output = it }
      val startMs = try {
        speaker.play(sound.samples, mayPlay, { isHeld }) {
          onStart(spokenMs(sound.samples, sound.sampleRate))
        }
      } catch (error: IllegalStateException) {
        closeOutput()
        throw error
      }
      if (!mayPlay()) closeOutput()
      outcome(startMs, focusLost)
    }
  }

  fun stopSpeaking() {
    stops.incrementAndGet()
    isHeld = false
    sounds.clear()
  }

  /** Gives the audio back to the other apps. */
  suspend fun endSpeaking() = withContext(playing) {
    closeOutput()
    if (hasFocus) audio.abandonAudioFocusRequest(focus)
    hasFocus = false
  }

  suspend fun release() {
    stopSpeaking()
    endSpeaking()
    withContext(speaking) {
      voice?.release()
      voice = null
      kept.clear()
    }
    withContext(listening) {
      recognizer?.release()
      recognizer = null
    }
  }

  private fun closeOutput() {
    output?.close()
    output = null
  }

  private fun takeFocus(isFirst: Boolean): Boolean {
    if (hasFocus && (!focusLost || !isFirst)) return !focusLost
    focusLost = false
    hasFocus = audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    return hasFocus
  }

  private fun outcome(startMs: Long?, lostAudio: Boolean) =
    mapOf("startMs" to startMs?.toDouble(), "lostAudio" to lostAudio)
}

/**
 * Having an echo canceler is not enough: Android has to turn it on for this kind
 * of recording. Needs the microphone permission, and records nothing.
 */
@SuppressLint("MissingPermission")
internal fun cancelsEcho(): Boolean = runCatching {
  if (!AcousticEchoCanceler.isAvailable()) return false
  val channel = AudioFormat.CHANNEL_IN_MONO
  val encoding = AudioFormat.ENCODING_PCM_16BIT
  val size = AudioRecord.getMinBufferSize(MICROPHONE_RATE, channel, encoding)
  val source = MediaRecorder.AudioSource.VOICE_COMMUNICATION
  val recorder = AudioRecord(source, MICROPHONE_RATE, channel, encoding, size)
  try {
    val canceler = AcousticEchoCanceler.create(recorder.audioSessionId)
    canceler?.enabled.also { canceler?.release() } == true
  } finally {
    recorder.release()
  }
}.getOrDefault(false)

/** Without this check the library ends the whole app when a file is missing. */
private fun path(directory: String, name: String): String {
  val file = File(directory, name)
  require(file.isFile) { "Missing voice file: $name" }
  return file.path
}

internal fun toSamples(pcm: ByteArray): FloatArray {
  val shorts = ByteBuffer.wrap(pcm).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
  return FloatArray(shorts.remaining()) { shorts[it] / 32_768f }
}

/**
 * The model adds about a second of silence around each text, which would cut the
 * sentences that are said in pieces. Only the pause that the text asks for stays.
 */
internal fun withoutEdges(samples: FloatArray, rate: Int, text: String): FloatArray {
  val first = samples.indexOfFirst { abs(it) > SILENCE_LEVEL }
  if (first < 0) return samples
  val start = maxOf(0, first - rate / 50)
  val pauseMs = when (text.trimEnd('"', '”', '»', ')', ' ').lastOrNull()) {
    '.', '!', '?', '…' -> 350
    ',', ';', ':' -> 180
    else -> 0
  }
  val end = samples.indexOfLast { abs(it) > SILENCE_LEVEL } + 1
  // The end is silence, also where the model had noise
  return samples.copyOfRange(start, end).copyOf(end - start + rate * pauseMs / 1_000)
}

/** Without the pause that `withoutEdges` leaves at the end. */
internal fun spokenMs(samples: FloatArray, rate: Int): Double =
  (samples.indexOfLast { it != 0f } + 1) * 1_000.0 / rate

private fun speechAttributes() = AudioAttributes.Builder()
  .setUsage(AudioAttributes.USAGE_MEDIA)
  .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
  .build()

/** One output for all the pieces of an answer: opening it again would be heard. */
private class SpeechOutput(val rate: Int) {
  // Short pieces, so that a stop is heard at once
  private val piece = rate / 20
  private var written = 0
  private val track: AudioTrack

  init {
    val format = AudioFormat.Builder()
      .setSampleRate(rate)
      .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
      .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
      .build()
    val smallest =
      AudioTrack.getMinBufferSize(rate, format.channelMask, AudioFormat.ENCODING_PCM_FLOAT)
    track = AudioTrack.Builder()
      .setAudioAttributes(speechAttributes())
      .setAudioFormat(format)
      .setBufferSizeInBytes(maxOf(smallest, piece * 2 * Float.SIZE_BYTES))
      .build()
    track.play()
  }

  /**
   * Returns how long the sound took to start, or null if it never did. It returns
   * a moment before the end, so that the next piece arrives in time.
   */
  fun play(
    samples: FloatArray,
    mayPlay: () -> Boolean,
    isHeld: () -> Boolean,
    onStart: () -> Unit,
  ): Long? {
    val asked = SystemClock.elapsedRealtime()
    val first = written
    var startMs: Long? = null
    fun noticeStart() {
      if (startMs == null && track.playbackHeadPosition > first) {
        startMs = SystemClock.elapsedRealtime() - asked
        onStart()
      }
    }
    /** Returns how long the sound was on hold. */
    fun waitWhileHeld(): Long {
      if (!isHeld()) return 0
      val start = SystemClock.elapsedRealtime()
      track.pause()
      while (isHeld() && mayPlay()) Thread.sleep(10)
      if (mayPlay()) track.play()
      return SystemClock.elapsedRealtime() - start
    }
    var position = 0
    while (position < samples.size && mayPlay()) {
      waitWhileHeld()
      if (!mayPlay()) break
      val size = minOf(piece, samples.size - position)
      val count = track.write(samples, position, size, AudioTrack.WRITE_BLOCKING)
      check(count > 0) { "The audio output failed: $count" }
      position += count
      written += count
      noticeStart()
    }
    var deadline = SystemClock.elapsedRealtime() + 1_000
    while (
      mayPlay() &&
      track.playbackHeadPosition < written - rate * EARLY_MS / 1_000 &&
      SystemClock.elapsedRealtime() < deadline
    ) {
      deadline += waitWhileHeld()
      Thread.sleep(10)
      noticeStart()
    }
    return startMs
  }

  fun close() {
    track.pause()
    track.flush()
    track.release()
  }
}
