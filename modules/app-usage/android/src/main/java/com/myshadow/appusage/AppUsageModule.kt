package com.myshadow.appusage

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject

/** Ponte com o JavaScript. O contrato, com os tipos, fica em shared/app-usage. */
class AppUsageModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val store: UsageStore
    get() = UsageStore.get(context)

  private val listener: (Intervention) -> Unit = { item ->
    sendEvent(EVENT, mapOf("json" to item.toJson().toString()))
  }

  override fun definition() = ModuleDefinition {
    Name("AppUsage")
    Events(EVENT)

    OnStartObserving { store.listeners.add(listener) }
    OnStopObserving { store.listeners.remove(listener) }
    OnDestroy { appContext.reactContext?.let { UsageStore.get(it).listeners.remove(listener) } }

    // As demais funções só podem ser chamadas quando isto é verdadeiro.
    Constant("isSupported") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.P }

    AsyncFunction("getStatus") {
      JSONObject()
        .put("scrollAccess", isServiceEnabled())
        .put("usageAccess", UsageAccess(context).isGranted())
        .put("notifications", InterventionNotifier(context).canNotify())
        .put("consentVersion", store.consentVersion)
        .toString()
    }

    AsyncFunction("setConsent") { version: Int ->
      store.setConsent(version, System.currentTimeMillis())
      FeedWatchService.running?.reload()
    }

    AsyncFunction("openScrollAccessSettings") {
      open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
    }

    AsyncFunction("openUsageAccessSettings") {
      val own = Uri.fromParts("package", context.packageName, null)
      val direct = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, own)
      // Nem todo fabricante abre direto na página do app.
      val found = direct.resolveActivity(context.packageManager) != null
      open(if (found) direct else Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
    }

    AsyncFunction("listApps") { InstalledApps(context).list().toString() }

    AsyncFunction("getAppIcon") { packageName: String -> InstalledApps(context).iconUri(packageName) }

    AsyncFunction("getConfig") {
      val config = store.config()
      JSONObject()
        .put("wantLess", JSONArray(config.wantLess))
        .put("wantMore", JSONArray(config.wantMore.keys))
        .put("scrollMinutes", config.scrollMinutes)
        .put("forgottenDays", config.forgottenDays)
        .put("remindersEnabled", config.remindersEnabled)
        .put("reminderHour", config.reminderHour)
        .toString()
    }

    AsyncFunction("setConfig") { json: String ->
      val config = JSONObject(json)
      store.setConfig(
        wantLess = config.strings("wantLess"),
        wantMore = config.strings("wantMore"),
        scrollMinutes = config.getInt("scrollMinutes"),
        forgottenDays = config.getInt("forgottenDays"),
        remindersEnabled = config.getBoolean("remindersEnabled"),
        reminderHour = config.getInt("reminderHour"),
        now = System.currentTimeMillis(),
      )
      FeedWatchService.running?.reload()
      DailyUsageWorker.schedule(context, store.config().reminderHour)
    }

    AsyncFunction("getUsage") { days: Int ->
      val now = System.currentTimeMillis()
      val usage = UsageAccess(context)
      if (usage.isGranted()) {
        store.saveForeground(usage.foregroundPerDay(now, ZoneId.systemDefault()), now)
      }
      store.usage(days, now).toString()
    }

    AsyncFunction("getInterventions") { limit: Int ->
      JSONArray(store.interventions(limit).map(Intervention::toJson)).toString()
    }

    AsyncFunction("clearHistory") { store.clearHistory() }
  }

  private fun open(intent: Intent) {
    context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  private fun isServiceEnabled(): Boolean {
    val enabled = Settings.Secure.getString(
      context.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
    ) ?: return false
    val own = ComponentName(context, FeedWatchService::class.java)
    return enabled.split(':').any { ComponentName.unflattenFromString(it) == own }
  }

  private fun JSONObject.strings(key: String): List<String> =
    getJSONArray(key).let { array -> List(array.length()) { array.getString(it) } }

  private companion object {
    const val EVENT = "onIntervention"
  }
}
