package com.myshadow.appusage

import android.content.Context
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.time.Duration
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.concurrent.TimeUnit

/** Uma vez por dia: guarda o uso e lembra, no máximo, de um app esquecido. */
class DailyUsageWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result {
    run(applicationContext, System.currentTimeMillis())
    return Result.success()
  }

  companion object {
    private const val NAME = "app-usage-daily"

    fun run(context: Context, now: Long) {
      val usage = UsageAccess(context)
      if (!usage.isGranted()) return
      val store = UsageStore.get(context)
      val zone = ZoneId.systemDefault()
      store.saveForeground(usage.foregroundPerDay(now, zone), now)

      val config = store.config()
      val installed = InstalledApps(context).let { apps ->
        config.wantMore.filterKeys { apps.launchIntent(it) != null }
      }
      val lastUsed = store.mergeLastUsed(usage.lastUsed(installed.keys, now))
      val notifier = InterventionNotifier(context)
      if (!config.remindersEnabled || !notifier.canNotify()) return

      val forgotten = ForgottenApps.find(installed, lastUsed, config.forgottenDays, now, zone)
        .filterNot { store.isMuted(it.packageName, now) }
      val app = ForgottenApps.nextToRemind(forgotten, store.lastReminded(), config.forgottenDays, now, zone)
        ?: return
      notifier.showForgotten(
        store.addIntervention(Intervention.KIND_FORGOTTEN, app.packageName, now, days = app.days),
      )
    }

    /** O horário é aproximado: o Android pode atrasar para economizar bateria. */
    fun schedule(context: Context, hour: Int) {
      val now = ZonedDateTime.now()
      val today = now.toLocalDate().atTime(hour, 0).atZone(now.zone)
      val next = if (today.isAfter(now)) today else today.plusDays(1)
      WorkManager.getInstance(context).enqueueUniquePeriodicWork(
        NAME,
        ExistingPeriodicWorkPolicy.CANCEL_AND_REENQUEUE,
        PeriodicWorkRequest.Builder(DailyUsageWorker::class.java, 24, TimeUnit.HOURS)
          .setInitialDelay(Duration.between(now, next).toMillis(), TimeUnit.MILLISECONDS)
          .build(),
      )
    }
  }
}
