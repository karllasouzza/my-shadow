package expo.modules.ainative

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class SpeechEdgesTest {
  private val rate = 1_000
  private val voice = FloatArray(300) { 0.5f }
  private val sound = FloatArray(400) + voice + FloatArray(500) { 0.001f }

  @Test fun keepsOnlyThePauseThatTheTextAsksFor() {
    assertEquals(20 + 300, withoutEdges(sound, rate, "que vivia num").size)
    assertEquals(20 + 300 + 180, withoutEdges(sound, rate, "Todos os dias,").size)
    assertEquals(20 + 300 + 350, withoutEdges(sound, rate, "Ele disse \"vamos.\"").size)
  }

  @Test fun measuresTheWordsWithoutThePause() {
    val cut = withoutEdges(sound, rate, "Todos os dias.")
    assertEquals(320.0, spokenMs(cut, rate), 0.0)
  }

  @Test fun losesNothingOfTheVoice() {
    val cut = withoutEdges(sound, rate, "Oi")
    assertArrayEquals(voice, cut.copyOfRange(20, 320), 0f)
    val silence = FloatArray(10)
    assertArrayEquals(silence, withoutEdges(silence, rate, "Oi"), 0f)
  }
}
