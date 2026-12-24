package com.myshadow.appusage

import android.app.Application
import android.app.NotificationManager
import android.graphics.Rect
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.time.Duration
import java.time.ZoneId
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSystemClock

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class FeedWatchServiceTest {
  private class MemoryVault : Vault {
    private var text: String? = null
    override fun read() = text
    override fun write(text: String) { this.text = text }
  }

  private val app: Application = RuntimeEnvironment.getApplication()
  private val store = UsageStore(MemoryVault(), ZoneId::systemDefault)
  private lateinit var service: FeedWatchService

  @Before
  fun setUp() {
    UsageStore.replace(store)
    store.setConfig(listOf(FEED_APP), emptyList(), 2, 3, false, 19, System.currentTimeMillis())
  }

  @After
  fun tearDown() = UsageStore.replace(null)

  private fun start(consent: Boolean = true) {
    if (consent) store.setConsent(1, System.currentTimeMillis())
    service = Robolectric.buildService(FeedWatchService::class.java).create().get()
    service.onServiceConnected()
  }

  private fun scroll(index: Int, packageName: String = FEED_APP) {
    val node = AccessibilityNodeInfo.obtain()
    node.setBoundsInScreen(Rect(0, 0, 320, app.resources.displayMetrics.heightPixels))
    val event = AccessibilityEvent.obtain(AccessibilityEvent.TYPE_VIEW_SCROLLED)
    event.packageName = packageName
    event.fromIndex = index
    event.toIndex = index
    event.itemCount = 100
    event.scrollDeltaX = 0
    event.scrollDeltaY = 1500
    // Se o texto da tela vazar para os dados salvos, o teste de privacidade pega.
    event.text.add(SECRET)
    shadowOf(event).setSourceNode(node)
    service.onAccessibilityEvent(event)
  }

  private fun swipeVideos(count: Int, packageName: String = FEED_APP) = repeat(count) {
    ShadowSystemClock.advanceBy(Duration.ofSeconds(10))
    scroll(it, packageName)
  }

  private fun notifications() =
    shadowOf(app.getSystemService(NotificationManager::class.java)).allNotifications

  @Test
  fun `avisa uma vez depois de dois minutos passando videos`() {
    start()
    swipeVideos(12)
    assertEquals(0, notifications().size)
    swipeVideos(3)
    assertEquals(1, notifications().size)
    assertEquals(
      "2 minutos rolando no $FEED_APP",
      notifications().single().extras.getString("android.title"),
    )
    val item = store.interventions(10).single()
    assertEquals(FEED_APP, item.packageName)
    assertEquals(2, item.minutes)
  }

  @Test
  fun `sem aceite nada e registrado`() {
    start(consent = false)
    swipeVideos(30)
    assertEquals(0, store.interventions(10).size)
    assertEquals(0, store.usage(1, System.currentTimeMillis()).length())
  }

  @Test
  fun `app fora da lista e ignorado`() {
    start()
    swipeVideos(30, "com.banco")
    assertEquals(0, store.usage(1, System.currentTimeMillis()).length())
  }

  @Test
  fun `o texto da tela nao e guardado`() {
    start()
    swipeVideos(30)
    val saved = store.usage(1, System.currentTimeMillis()).toString() +
      store.interventions(10).map { it.toJson() }
    assertFalse(saved.contains(SECRET))
  }

  @Test
  fun `botao mais 5 min registra a resposta e adia o proximo aviso`() {
    start()
    swipeVideos(15)
    val action = notifications().single().actions.first { it.title == "Mais 5 min" }
    val intent = shadowOf(action.actionIntent).savedIntent
    InterventionReceiver().onReceive(app, intent)
    assertEquals(Intervention.SNOOZE, store.interventions(1).single().response)
    assertEquals(0, notifications().size)

    swipeVideos(20)
    assertEquals(1, store.interventions(10).size)
    swipeVideos(12)
    assertEquals(2, store.interventions(10).size)
  }

  @Test
  fun `botao hoje nao cala o app`() {
    start()
    swipeVideos(15)
    val action = notifications().single().actions.first { it.title == "Hoje não" }
    InterventionReceiver().onReceive(app, shadowOf(action.actionIntent).savedIntent)
    swipeVideos(100)
    assertEquals(1, store.interventions(10).size)
  }

  private companion object {
    const val FEED_APP = "com.exemplo.videos"
    const val SECRET = "mensagem particular"
  }
}
