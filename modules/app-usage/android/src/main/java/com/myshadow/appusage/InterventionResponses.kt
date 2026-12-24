package com.myshadow.appusage

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle

/** Registra o botão tocado e aplica o efeito fixo dele. */
internal fun handleResponse(context: Context, intent: Intent): Intervention? {
  val id = intent.getStringExtra(InterventionNotifier.EXTRA_ID) ?: return null
  val response = intent.getStringExtra(InterventionNotifier.EXTRA_RESPONSE) ?: return null
  val store = UsageStore.get(context)
  val now = System.currentTimeMillis()
  val item = store.respond(id, response, now) ?: return null
  if (response == Intervention.MUTE_TODAY) store.muteToday(item.packageName, now)
  FeedWatchService.running?.onResponse(item)
  if (response != Intervention.DISMISSED) InterventionNotifier(context).cancel(item)
  return item
}

class InterventionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    handleResponse(context, intent)
  }
}

/**
 * Abre o app sugerido. É uma tela invisível porque o Android não deixa um
 * receptor abrir outro app a partir de uma notificação.
 */
class OpenAppActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val item = handleResponse(this, intent)
    val target = item?.let { it.suggestedPackage ?: it.packageName }
    target?.let { InstalledApps(this).launchIntent(it) }?.let(::startActivity)
    finish()
  }
}
