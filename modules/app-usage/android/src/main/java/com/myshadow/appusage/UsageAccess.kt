package com.myshadow.appusage

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.Process
import java.time.LocalDate
import java.time.ZoneId

/** Leitura do histórico de uso do Android. Exige "Acesso ao uso". */
class UsageAccess(private val context: Context) {
  private val manager = context.getSystemService(UsageStatsManager::class.java)

  fun isGranted(): Boolean {
    val ops = context.getSystemService(AppOpsManager::class.java)
    @Suppress("DEPRECATION")
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  fun lastUsed(packages: Set<String>, now: Long): Map<String, Long> {
    val stats = manager.queryAndAggregateUsageStats(now - LOOK_BACK_MS, now)
    return packages.mapNotNull { name ->
      stats[name]?.lastTimeUsed?.takeIf { it in 1..now }?.let { name to it }
    }.toMap()
  }

  /** O Android guarda os eventos por poucos dias; por isso a leitura é salva a cada dia. */
  fun foregroundPerDay(now: Long, zone: ZoneId): Map<LocalDate, Map<String, Long>> {
    val today = java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    val start = today.minusDays(EVENT_DAYS).atStartOfDay(zone).toInstant().toEpochMilli()
    val source = manager.queryEvents(start, now) ?: return emptyMap()
    val events = ArrayList<ForegroundEvent>()
    val event = UsageEvents.Event()
    while (source.getNextEvent(event)) {
      val type = when (event.eventType) {
        ACTIVITY_RESUMED -> ForegroundEvent.Type.RESUMED
        ACTIVITY_PAUSED -> ForegroundEvent.Type.PAUSED
        SCREEN_NON_INTERACTIVE, DEVICE_SHUTDOWN -> ForegroundEvent.Type.ALL_STOPPED
        else -> continue
      }
      events += ForegroundEvent(type, event.packageName ?: continue, event.className, event.timeStamp)
    }
    return ForegroundTime.perDay(events, now, zone)
  }

  private companion object {
    const val LOOK_BACK_MS = 60L * 24 * 60 * 60 * 1000
    const val EVENT_DAYS = 3L

    // Mesmos valores de UsageEvents.Event, cujos nomes só existem a partir da API 28/29.
    const val ACTIVITY_RESUMED = 1
    const val ACTIVITY_PAUSED = 2
    const val SCREEN_NON_INTERACTIVE = 16
    const val DEVICE_SHUTDOWN = 26
  }
}
