package com.myshadow.appusage

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** Mostra os avisos. Os botões são fixos; nenhuma IA escolhe o que eles fazem. */
class InterventionNotifier(private val context: Context) {
  private val apps = InstalledApps(context)

  fun canNotify(): Boolean = NotificationManagerCompat.from(context).areNotificationsEnabled()

  fun showScroll(item: Intervention, kind: FeedKind) {
    val app = apps.label(item.packageName)
    val time = if (item.minutes == 1) "1 minuto" else "${item.minutes} minutos"
    val body = StringBuilder()
    if (kind == FeedKind.SHORT_VIDEO && item.videos > 1) {
      body.append("Já passaram uns ${item.videos} vídeos. ")
    }
    val suggestion = item.suggestedPackage?.let(apps::label)
    body.append(
      when {
        suggestion == null -> "Ainda é isso que você quer agora?"
        item.days > 0 -> "O $suggestion espera há ${days(item.days)}. Quer trocar?"
        else -> "Quer trocar pelo $suggestion?"
      },
    )
    val builder = base(item, "$time rolando no $app", body.toString())
    if (suggestion != null) {
      builder.addAction(0, context.getString(R.string.app_usage_action_open, suggestion), open(item))
    } else {
      builder.addAction(0, context.getString(R.string.app_usage_action_leave), respond(item, Intervention.LEAVE))
    }
    builder
      .addAction(0, context.getString(R.string.app_usage_action_snooze), respond(item, Intervention.SNOOZE))
      .addAction(0, context.getString(R.string.app_usage_action_mute), respond(item, Intervention.MUTE_TODAY))
    post(item, builder)
  }

  fun showForgotten(item: Intervention) {
    val app = apps.label(item.packageName)
    post(
      item,
      base(item, "Faz ${days(item.days)} que você não abre o $app", "Cinco minutos já contam.")
        .addAction(0, context.getString(R.string.app_usage_action_open, app), open(item))
        .addAction(0, context.getString(R.string.app_usage_action_mute), respond(item, Intervention.MUTE_TODAY)),
    )
  }

  fun cancel(item: Intervention) =
    NotificationManagerCompat.from(context).cancel(tag(item), NOTIFICATION_ID)

  private fun days(count: Int) = if (count == 1) "1 dia" else "$count dias"

  private fun base(item: Intervention, title: String, body: String): NotificationCompat.Builder {
    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.app_usage_ic_cat)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      // Na tela bloqueada, não mostra quais apps a pessoa usa.
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setAutoCancel(true)
      .setDeleteIntent(respond(item, Intervention.DISMISSED))
    apps.launchIntent(context.packageName)?.let {
      builder.setContentIntent(PendingIntent.getActivity(context, 0, it, FLAGS))
    }
    return builder
  }

  private fun post(item: Intervention, builder: NotificationCompat.Builder) {
    val manager = NotificationManagerCompat.from(context)
    manager.createNotificationChannel(
      NotificationChannel(
        CHANNEL,
        context.getString(R.string.app_usage_channel_name),
        NotificationManager.IMPORTANCE_HIGH,
      ).apply { description = context.getString(R.string.app_usage_channel_description) },
    )
    try {
      manager.notify(tag(item), NOTIFICATION_ID, builder.build())
    } catch (_: SecurityException) {
      // A permissão de notificar pode cair entre a checagem e o envio.
    }
  }

  /** Um aviso novo do mesmo app ocupa o lugar do anterior. */
  private fun tag(item: Intervention) = "${item.kind}:${item.packageName}"

  private fun respond(item: Intervention, response: String): PendingIntent =
    PendingIntent.getBroadcast(context, 0, intentFor(InterventionReceiver::class.java, item, response), FLAGS)

  private fun open(item: Intervention): PendingIntent = PendingIntent.getActivity(
    context, 0, intentFor(OpenAppActivity::class.java, item, Intervention.OPEN_APP), FLAGS,
  )

  /** O data URI distingue um PendingIntent do outro; extras sozinhos não bastam. */
  private fun intentFor(target: Class<*>, item: Intervention, response: String) =
    Intent(context, target)
      .setData(Uri.parse("sombra://aviso/${item.id}/$response"))
      .putExtra(EXTRA_ID, item.id)
      .putExtra(EXTRA_RESPONSE, response)

  companion object {
    const val EXTRA_ID = "id"
    const val EXTRA_RESPONSE = "response"
    private const val CHANNEL = "app_usage_interventions"
    private const val NOTIFICATION_ID = 7201
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  }
}
