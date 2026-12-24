package com.myshadow.appusage

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.graphics.Rect
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import androidx.annotation.RequiresApi
import java.time.ZoneId

/**
 * Percebe a rolagem de feeds nos apps escolhidos.
 *
 * O serviço usa a forma da lista que rolou (posição, tamanho, id do elemento) e
 * se há campo de texto na janela. Ele não lê nem guarda o texto dos eventos ou
 * dos elementos; quem mexer aqui precisa manter isso, porque é o que a tela de
 * aceite promete.
 *
 * Antes do Android 9 o sistema não informa o sentido da rolagem, então o serviço
 * fica desativado no manifesto (app_usage_supported).
 */
@RequiresApi(28)
class FeedWatchService : AccessibilityService() {
  private val sessions = HashMap<String, FeedSession>()
  private lateinit var store: UsageStore
  private lateinit var notifier: InterventionNotifier
  private var config = UsageConfig()
  private var textFieldCheck: TextFieldCheck? = null

  private class TextFieldCheck(val windowId: Int, val at: Long, val found: Boolean)

  override fun onCreate() {
    super.onCreate()
    store = UsageStore.get(this)
    notifier = InterventionNotifier(this)
  }

  public override fun onServiceConnected() {
    running = this
    applyChosenApps()
  }

  override fun onDestroy() {
    if (running === this) running = null
    store.flush()
    super.onDestroy()
  }

  override fun onInterrupt() = Unit

  /** Pode ser chamado de qualquer thread. */
  fun reload() = mainExecutor.execute(::applyChosenApps)

  /** Restringe os eventos aos apps escolhidos. Sem aceite ou sem apps, não recebe nenhum. */
  private fun applyChosenApps() {
    config = store.config()
    val chosen = if (store.consentVersion > 0) config.wantLess else emptySet()
    sessions.keys.retainAll(chosen)
    val info: AccessibilityServiceInfo = serviceInfo ?: return
    // Lista vazia significaria "todos os apps" para o Android.
    info.packageNames = chosen.ifEmpty { setOf(NO_APP) }.toTypedArray()
    serviceInfo = info
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent) {
    val packageName = event.packageName?.toString() ?: return
    if (store.consentVersion == 0 || packageName !in config.wantLess) return
    val session = sessions.getOrPut(packageName, ::FeedSession)

    if (event.eventType != AccessibilityEvent.TYPE_VIEW_SCROLLED) {
      if (Log.isLoggable(TAG, Log.DEBUG)) Log.d(TAG, "$packageName outra janela")
      session.onElsewhere()
      return
    }

    val source = event.source
    if (source == null) {
      if (Log.isLoggable(TAG, Log.DEBUG)) Log.d(TAG, "$packageName rolagem sem origem, deltaY=${event.scrollDeltaY}")
      return
    }
    val sample = sample(event, source, session)
    val match = FeedClassifier.classify(sample) { hasTextField(source.windowId) }
    // Para descobrir por que um app deixou de ser reconhecido. Só mostra a estrutura:
    // adb shell setprop log.tag.AppUsage DEBUG
    if (Log.isLoggable(TAG, Log.DEBUG)) Log.d(TAG, "$packageName $match $sample")
    if (match == null) {
      // Carrosséis e listas pequenas rolam dentro do próprio feed e não o interrompem.
      if (textFieldCheck?.let { it.windowId == source.windowId && it.found } == true) session.onElsewhere()
      return
    }

    if (match.kind == FeedKind.SHORT_VIDEO) session.videoList = source.hashCode()
    val now = SystemClock.elapsedRealtime()
    val today = System.currentTimeMillis()
    val progress = session.onFeed(now, match.videoIndex, match.passedVideo)
    store.addScroll(packageName, progress.addedMs, progress.addedVideos, today)

    val limit = config.scrollMinutes * 60_000L
    if (session.shouldAlert(now, limit) && !store.isMuted(packageName, today) && notifier.canNotify()) {
      session.quietFor(now, FeedSession.REPEAT_MS)
      alert(packageName, session, match.kind, today)
    }
  }

  private fun alert(packageName: String, session: FeedSession, kind: FeedKind, now: Long) {
    val suggestion = suggestion(now)
    val item = store.addIntervention(
      kind = Intervention.KIND_SCROLL,
      packageName = packageName,
      now = now,
      minutes = (session.activeMs / 60_000).toInt(),
      videos = session.videos,
      days = suggestion?.days ?: 0,
      suggestedPackage = suggestion?.packageName,
    )
    notifier.showScroll(item, kind)
  }

  /** O app que a pessoa quer usar mais e está parado há mais tempo. */
  private fun suggestion(now: Long): ForgottenApp? {
    val installed = config.wantMore.filterKeys { packageManager.getLaunchIntentForPackage(it) != null }
    if (installed.isEmpty()) return null
    val usage = UsageAccess(this)
    // Sem acesso ao uso não dá para afirmar há quantos dias o app está parado.
    if (!usage.isGranted()) return ForgottenApp(installed.keys.first(), 0)
    val lastUsed = store.mergeLastUsed(usage.lastUsed(installed.keys, now))
    return ForgottenApps.find(installed, lastUsed, 0, now, ZoneId.systemDefault()).firstOrNull()
  }

  fun onResponse(item: Intervention) {
    val session = sessions[item.packageName] ?: return
    when (item.response) {
      Intervention.SNOOZE -> session.quietFor(SystemClock.elapsedRealtime(), FeedSession.SNOOZE_MS)
      Intervention.OPEN_APP -> session.restart()
      Intervention.LEAVE -> {
        session.restart()
        performGlobalAction(GLOBAL_ACTION_HOME)
      }
    }
  }

  private fun sample(
    event: AccessibilityEvent,
    source: AccessibilityNodeInfo,
    session: FeedSession,
  ): ScrollSample {
    val bounds = Rect().also(source::getBoundsInScreen)
    // -1 nos dois eixos é como o Android diz "não informado".
    val hasDelta = event.scrollDeltaX != -1 || event.scrollDeltaY != -1
    return ScrollSample(
      viewIds = viewIds(source),
      fromIndex = event.fromIndex,
      toIndex = event.toIndex,
      itemCount = event.itemCount,
      deltaX = if (hasDelta) event.scrollDeltaX else 0,
      deltaY = if (hasDelta) event.scrollDeltaY else 0,
      heightRatio = bounds.height().toFloat() / resources.displayMetrics.heightPixels,
      listHeight = bounds.height(),
      knownVideoList = session.videoList == source.hashCode(),
    )
  }

  private fun viewIds(source: AccessibilityNodeInfo): List<String> {
    val ids = ArrayList<String>()
    var node: AccessibilityNodeInfo? = source
    repeat(MAX_PARENTS) {
      val current = node ?: return ids
      current.viewIdResourceName?.let { ids += it.substringAfterLast('/') }
      node = current.parent
    }
    return ids
  }

  /** Percorrer a janela custa caro, então a resposta vale por alguns segundos. */
  private fun hasTextField(windowId: Int): Boolean {
    val now = SystemClock.elapsedRealtime()
    textFieldCheck?.let { if (it.windowId == windowId && now - it.at < CHECK_VALID_MS) return it.found }

    val queue = ArrayDeque<AccessibilityNodeInfo>()
    rootInActiveWindow?.let(queue::add)
    var visited = 0
    var found = false
    while (queue.isNotEmpty() && visited < MAX_NODES && !found) {
      val node = queue.removeFirst()
      visited++
      found = node.isEditable && node.isVisibleToUser
      for (index in 0 until node.childCount) node.getChild(index)?.let(queue::add)
    }
    textFieldCheck = TextFieldCheck(windowId, now, found)
    return found
  }

  companion object {
    private const val TAG = "AppUsage"
    private const val NO_APP = "com.myshadow.appusage.nenhum"
    private const val MAX_PARENTS = 4
    private const val MAX_NODES = 250
    private const val CHECK_VALID_MS = 5_000L

    @Volatile
    var running: FeedWatchService? = null
      private set
  }
}
