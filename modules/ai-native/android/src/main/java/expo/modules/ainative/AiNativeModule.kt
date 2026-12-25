package expo.modules.ainative

import android.content.Context
import android.media.AudioManager
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import kotlinx.coroutines.runBlocking

class AiNativeModule : Module() {
  private val vault = FileVault(::keystoreKey)
  private val speechDelegate = lazy {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    SpeechEngine(context.getSystemService(Context.AUDIO_SERVICE) as AudioManager)
  }
  private val speech by speechDelegate

  override fun definition() = ModuleDefinition {
    Name("AiNative")
    Events("onSoundStart")

    Function("getAvailableMemory") { readAvailableMemory(File("/proc/meminfo")) }
    Function("getCpuMaxFrequencies") { readCpuMaxFrequencies(File("/sys/devices/system/cpu")) }

    AsyncFunction("encryptFile") { source: String, target: String, header: String ->
      vault.encrypt(File(source), File(target), header)
    }
    AsyncFunction("decryptFile") { source: String, target: String ->
      vault.decrypt(File(source), File(target))
    }
    AsyncFunction("readFileHeader") { source: String -> vault.readHeader(File(source)) }

    AsyncFunction("sha256OfFile") { source: String -> sha256Of(File(source)) }

    AsyncFunction("loadListening") Coroutine { directory: String, threads: Int ->
      speech.loadListening(directory, threads)
    }
    AsyncFunction("loadSpeaking") Coroutine { directory: String, threads: Int ->
      speech.loadSpeaking(directory, threads)
    }
    AsyncFunction("transcribe") Coroutine { pcm: ByteArray -> speech.transcribe(pcm) }
    AsyncFunction("synthesize") Coroutine { text: String, speaker: Int, keep: Boolean ->
      speech.synthesize(text, speaker, keep)
    }
    Function("dropSound") { id: Int -> speech.dropSound(id) }
    AsyncFunction("play") Coroutine { id: Int, isFirst: Boolean ->
      speech.play(id, isFirst) { spokenMs ->
        sendEvent("onSoundStart", mapOf("sound" to id, "spokenMs" to spokenMs))
      }
    }
    Function("stopSpeaking") { speech.stopSpeaking() }
    Function("holdSpeaking") { speech.isHeld = true }
    Function("resumeSpeaking") { speech.isHeld = false }
    Function("cancelsEcho") { cancelsEcho() }
    AsyncFunction("endSpeaking") Coroutine { -> speech.endSpeaking() }
    AsyncFunction("releaseSpeech") Coroutine { -> speech.release() }

    OnDestroy { if (speechDelegate.isInitialized()) runBlocking { speech.release() } }
  }
}

/** Never leaves the device; if Android discards it, the old files can't be opened. */
private fun keystoreKey(): SecretKey {
  val alias = "ai-file-vault"
  val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  (store.getKey(alias, null) as? SecretKey)?.let { return it }

  val purposes = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
  return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
    init(
      KeyGenParameterSpec.Builder(alias, purposes)
        .setKeySize(256)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build(),
    )
    generateKey()
  }
}

/** Lowercase hexadecimal. Reads in pieces, because voice files are large. */
internal fun sha256Of(file: File): String {
  val digest = MessageDigest.getInstance("SHA-256")
  file.inputStream().use { input ->
    val buffer = ByteArray(1024 * 1024)
    while (true) {
      val count = input.read(buffer)
      if (count < 0) break
      digest.update(buffer, 0, count)
    }
  }
  return digest.digest().joinToString("") { "%02x".format(it) }
}

/** Bytes the system can hand out without swapping, or null when unreadable. */
internal fun readAvailableMemory(meminfo: File): Double? = runCatching {
  meminfo.useLines { lines ->
    lines.firstOrNull { it.startsWith("MemAvailable:") }
      ?.split(Regex("\\s+"))?.get(1)?.toDouble()?.times(1024)
  }
}.getOrNull()

/** Maximum frequency of each core in kHz; empty when any core is unreadable. */
internal fun readCpuMaxFrequencies(cpuRoot: File): List<Int> = runCatching {
  (0 until Runtime.getRuntime().availableProcessors()).map { core ->
    File(cpuRoot, "cpu$core/cpufreq/cpuinfo_max_freq").readText().trim().toInt()
  }
}.getOrDefault(emptyList())
