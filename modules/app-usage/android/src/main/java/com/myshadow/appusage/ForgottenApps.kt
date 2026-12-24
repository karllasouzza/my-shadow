package com.myshadow.appusage

import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit

data class ForgottenApp(val packageName: String, val days: Int)

object ForgottenApps {
  /**
   * Apps que a pessoa quer usar mais e não abre há [limitDays] dias ou mais, do
   * mais esquecido para o menos.
   *
   * [since] é quando cada app foi escolhido: quem nunca abriu o app conta a
   * partir daí, e não desde sempre.
   */
  fun find(
    since: Map<String, Long>,
    lastUsed: Map<String, Long>,
    limitDays: Int,
    now: Long,
    zone: ZoneId,
  ): List<ForgottenApp> = since
    .map { (packageName, chosenAt) ->
      // Data no futuro vem de relógio que já esteve errado; não vale como uso.
      val used = lastUsed[packageName]?.takeIf { it <= now }
      ForgottenApp(packageName, daysBetween(maxOf(chosenAt, used ?: 0L), now, zone))
    }
    .filter { it.days >= limitDays }
    .sortedByDescending { it.days }

  /** Um app só volta a ser lembrado depois de outro período inteiro sem abrir. */
  fun nextToRemind(
    forgotten: List<ForgottenApp>,
    lastReminded: Map<String, Long>,
    limitDays: Int,
    now: Long,
    zone: ZoneId,
  ): ForgottenApp? = forgotten.firstOrNull { app ->
    val reminded = lastReminded[app.packageName]
    reminded == null || daysBetween(reminded, now, zone) >= limitDays
  }

  private fun daysBetween(from: Long, to: Long, zone: ZoneId): Int = ChronoUnit.DAYS.between(
    Instant.ofEpochMilli(from).atZone(zone).toLocalDate(),
    Instant.ofEpochMilli(to).atZone(zone).toLocalDate(),
  ).toInt().coerceAtLeast(0)
}
