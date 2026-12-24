package com.myshadow.appusage

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FeedRulesTest {
  private fun sample(
    ids: List<String> = emptyList(),
    from: Int = 3,
    to: Int = 3,
    count: Int = 20,
    dx: Int = 0,
    dy: Int = 900,
    height: Float = 0.9f,
    known: Boolean = false,
  ) = ScrollSample(ids, from, to, count, dx, dy, height, 2000, known)

  private fun classify(sample: ScrollSample, textField: Boolean = false) =
    FeedClassifier.classify(sample) { textField }

  @Test
  fun `reconhece video de tela cheia sem conhecer o id do app`() {
    assertEquals(FeedMatch(FeedKind.SHORT_VIDEO, 3), classify(sample()))
  }

  @Test
  fun `campo de comentario na tela nao esconde o video`() {
    assertEquals(FeedKind.SHORT_VIDEO, classify(sample(), textField = true)?.kind)
    // No meio da passagem dois vídeos aparecem ao mesmo tempo.
    assertEquals(
      FeedMatch(FeedKind.SHORT_VIDEO, null),
      classify(sample(from = 3, to = 4, known = true), textField = true),
    )
  }

  @Test
  fun `usa o id conhecido mesmo sem posicao`() {
    val match = classify(sample(ids = listOf("x", "clips_viewer_view_pager"), from = -1, to = -1, dy = 0))
    assertEquals(FeedMatch(FeedKind.SHORT_VIDEO, null), match)
  }

  @Test
  fun `conta o video pelo deslocamento quando o app nao informa a posicao`() {
    // Valores medidos nos Shorts em um Xiaomi com Android 14.
    val shorts = sample(ids = listOf("reel_recycler"), from = -1, to = -1, count = -1, dy = 1171)
    val session = FeedSession()
    session.onFeed(0, null, classify(shorts.copy(deltaY = 15))!!.passedVideo)
    assertEquals(0, session.videos)
    session.onFeed(8_000, null, classify(shorts)!!.passedVideo)
    assertEquals(1, session.videos)
    assertEquals(
      FeedMatch(FeedKind.SHORT_VIDEO, null, passedVideo = true),
      classify(shorts.copy(viewIds = listOf("reel_player_underlay"))),
    )
  }

  @Test
  fun `carrossel de lado, lista pequena e conversa nao contam`() {
    assertNull(classify(sample(dx = 800, dy = 0)))
    assertNull(classify(sample(from = 0, to = 4, height = 0.3f)))
    assertNull(classify(sample(from = 10, to = 18), textField = true))
  }

  @Test
  fun `feed comum conta sem numero de videos`() {
    assertEquals(FeedMatch(FeedKind.FEED, null), classify(sample(from = 10, to = 13)))
  }

  @Test
  fun `dois minutos passando videos disparam o aviso`() {
    val session = FeedSession()
    var now = 0L
    var video = 0
    while (now < 110_000) {
      session.onFeed(now, video++)
      assertFalse(session.shouldAlert(now, 120_000))
      now += 10_000
    }
    session.onFeed(120_000, video)
    assertTrue(session.shouldAlert(120_000, 120_000))
    assertEquals(11, session.videos)
  }

  @Test
  fun `app aberto sem rolar nao acumula tempo`() {
    val session = FeedSession()
    session.onFeed(0, 0)
    val progress = session.onFeed(150_000, 1)
    assertEquals(FeedSession.MAX_GAP_MS, progress.addedMs)
    assertFalse(session.shouldAlert(150_000, 120_000))
  }

  @Test
  fun `tempo em mensagens nao conta e o feed continua depois`() {
    val session = FeedSession()
    session.onFeed(0, 0)
    session.onFeed(20_000, 1)
    session.onElsewhere()
    assertEquals(0, session.onFeed(70_000, 1).addedMs)
    assertEquals(10_000, session.onFeed(80_000, 2).addedMs)
    assertEquals(30_000, session.activeMs)
  }

  @Test
  fun `pausa longa recomeca do zero`() {
    val session = FeedSession()
    session.onFeed(0, 0)
    session.onFeed(50_000, 1)
    session.onFeed(50_000 + FeedSession.BREAK_MS + 1, 2)
    assertEquals(0, session.activeMs)
    assertEquals(0, session.videos)
  }

  @Test
  fun `um gesto so, por mais longo que seja, nao dispara`() {
    val session = FeedSession()
    for (now in 0L..130_000L step 100) session.onFeed(now, null)
    assertFalse(session.shouldAlert(130_000, 120_000))
  }
}
