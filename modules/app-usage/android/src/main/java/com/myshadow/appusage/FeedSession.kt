package com.myshadow.appusage

/** Quanto um evento acrescentou à rolagem. */
data class FeedProgress(val addedMs: Long, val addedVideos: Int)

/**
 * Uma sequência de rolagem em um app. O tempo só avança com eventos de feed:
 * deixar o app aberto, ou trocar mensagens nele, não conta.
 *
 * Os tempos são de um relógio que não volta (SystemClock.elapsedRealtime).
 */
class FeedSession {
  var activeMs = 0L
    private set
  var videos = 0
    private set
  private var movements = 0
  private var lastAt: Long? = null
  private var paused = false
  private var lastVideoIndex: Int? = null

  /** Identifica a lista de vídeos em que a pessoa está. */
  var videoList: Int? = null
  private var quietUntil = 0L

  fun onFeed(now: Long, videoIndex: Int?, passedVideo: Boolean = false): FeedProgress {
    val gap = lastAt?.let { now - it }
    if (gap == null || gap > BREAK_MS) restart()

    val added = if (gap == null || gap > BREAK_MS || paused) 0L else gap.coerceIn(0, MAX_GAP_MS)
    val newVideo = passedVideo ||
      (videoIndex != null && lastVideoIndex != null && videoIndex != lastVideoIndex)
    if (videoIndex != null) lastVideoIndex = videoIndex

    activeMs += added
    if (newVideo) videos++
    if (gap == null || gap >= MOVEMENT_GAP_MS || newVideo) movements++
    lastAt = now
    paused = false
    return FeedProgress(added, if (newVideo) 1 else 0)
  }

  /** A pessoa foi para outra parte do app, como mensagens ou comentários. */
  fun onElsewhere() {
    paused = true
  }

  fun shouldAlert(now: Long, limitMs: Long): Boolean =
    activeMs >= limitMs && movements >= MIN_MOVEMENTS && now >= quietUntil

  fun quietFor(now: Long, ms: Long) {
    quietUntil = now + ms
  }

  fun restart() {
    activeMs = 0
    videos = 0
    movements = 0
    lastVideoIndex = null
    lastAt = null
    paused = false
  }

  companion object {
    /** Um vídeo assistido sem tocar na tela conta até este tanto. */
    const val MAX_GAP_MS = 60_000L

    /** Passado este tempo sem rolar, a próxima rolagem começa do zero. */
    const val BREAK_MS = 180_000L

    /** Eventos mais próximos que isto são o mesmo gesto. */
    const val MOVEMENT_GAP_MS = 700L
    const val MIN_MOVEMENTS = 3
    const val REPEAT_MS = 10 * 60_000L
    const val SNOOZE_MS = 5 * 60_000L
  }
}
