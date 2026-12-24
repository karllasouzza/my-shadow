package com.myshadow.appusage

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

data class ForegroundEvent(
  val type: Type,
  val packageName: String,
  val className: String?,
  val at: Long,
) {
  enum class Type { RESUMED, PAUSED, ALL_STOPPED }
}

/** Soma o tempo de cada app na tela, por dia, a partir dos eventos do sistema. */
object ForegroundTime {
  fun perDay(
    events: List<ForegroundEvent>,
    now: Long,
    zone: ZoneId,
  ): Map<LocalDate, Map<String, Long>> {
    val totals = HashMap<LocalDate, HashMap<String, Long>>()
    val openScreens = HashMap<String, MutableSet<String?>>()
    val startedAt = HashMap<String, Long>()

    fun close(packageName: String, at: Long) {
      var start = startedAt.remove(packageName) ?: return
      while (start < at) {
        val day = Instant.ofEpochMilli(start).atZone(zone).toLocalDate()
        val midnight = day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
        val end = minOf(at, midnight)
        totals.getOrPut(day) { HashMap() }.merge(packageName, end - start, Long::plus)
        start = end
      }
    }

    for (event in events.filter { it.at <= now }.sortedBy { it.at }) {
      when (event.type) {
        ForegroundEvent.Type.RESUMED -> {
          openScreens.getOrPut(event.packageName) { HashSet() }.add(event.className)
          startedAt.putIfAbsent(event.packageName, event.at)
        }
        ForegroundEvent.Type.PAUSED -> {
          val screens = openScreens[event.packageName] ?: continue
          screens.remove(event.className)
          if (screens.isEmpty()) close(event.packageName, event.at)
        }
        ForegroundEvent.Type.ALL_STOPPED -> {
          startedAt.keys.toList().forEach { close(it, event.at) }
          openScreens.clear()
        }
      }
    }
    startedAt.keys.toList().forEach { close(it, now) }
    return totals
  }
}
