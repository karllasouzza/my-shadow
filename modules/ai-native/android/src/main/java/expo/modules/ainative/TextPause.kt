package expo.modules.ainative

/**
 * Makes the text model wait between two words. The native side is in
 * patches/llama.rn@0.13.0.patch.
 */
internal object TextPause {
  private external fun set(paused: Boolean)

  inline fun <T> during(work: () -> T): T {
    tell(true)
    try {
      return work()
    } finally {
      tell(false)
    }
  }

  /** Without the library there is no text being written, and nothing to pause. */
  fun tell(paused: Boolean) {
    try {
      set(paused)
    } catch (_: UnsatisfiedLinkError) {
    }
  }
}
