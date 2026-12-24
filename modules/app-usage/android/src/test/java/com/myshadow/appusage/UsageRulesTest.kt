package com.myshadow.appusage

import com.myshadow.appusage.ForegroundEvent.Type.ALL_STOPPED
import com.myshadow.appusage.ForegroundEvent.Type.PAUSED
import com.myshadow.appusage.ForegroundEvent.Type.RESUMED
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UsageRulesTest {
  private val zone = ZoneId.of("America/Sao_Paulo")
  private fun at(text: String) = LocalDateTime.parse(text).atZone(zone).toInstant().toEpochMilli()
  private val now = at("2026-12-24T19:00")

  @Test
  fun `ordena do mais esquecido e respeita o limite`() {
    val since = mapOf("livro" to at("2026-12-01T10:00"), "idioma" to at("2026-12-01T10:00"), "usado" to 0L)
    val used = mapOf(
      "livro" to at("2026-12-20T23:50"),
      "idioma" to at("2026-12-10T08:00"),
      "usado" to at("2026-12-24T08:00"),
    )
    assertEquals(
      listOf(ForgottenApp("idioma", 14), ForgottenApp("livro", 4)),
      ForgottenApps.find(since, used, 3, now, zone),
    )
  }

  @Test
  fun `app nunca aberto conta desde a escolha e data futura nao vale`() {
    val since = mapOf("novo" to at("2026-12-23T10:00"), "relogio" to at("2026-12-20T10:00"))
    val used = mapOf("relogio" to at("2027-01-10T10:00"))
    assertEquals(listOf(ForgottenApp("relogio", 4)), ForgottenApps.find(since, used, 3, now, zone))
  }

  @Test
  fun `nao repete o mesmo lembrete no dia seguinte`() {
    val forgotten = listOf(ForgottenApp("idioma", 14), ForgottenApp("livro", 4))
    val yesterday = at("2026-12-23T19:00")
    val next = ForgottenApps.nextToRemind(forgotten, mapOf("idioma" to yesterday), 3, now, zone)
    assertEquals("livro", next?.packageName)
    val both = mapOf("idioma" to yesterday, "livro" to yesterday)
    assertNull(ForgottenApps.nextToRemind(forgotten, both, 3, now, zone))
  }

  @Test
  fun `divide o tempo na meia-noite e fecha tudo ao apagar a tela`() {
    val events = listOf(
      ForegroundEvent(RESUMED, "a", "Tela1", at("2026-12-23T23:50")),
      ForegroundEvent(RESUMED, "a", "Tela2", at("2026-12-23T23:55")),
      ForegroundEvent(PAUSED, "a", "Tela1", at("2026-12-23T23:56")),
      ForegroundEvent(ALL_STOPPED, "android", null, at("2026-12-24T00:20")),
      ForegroundEvent(RESUMED, "b", "Tela", at("2026-12-24T18:59")),
    )
    val minute = 60_000L
    assertEquals(
      mapOf(
        LocalDate.parse("2026-12-23") to mapOf("a" to 10 * minute),
        LocalDate.parse("2026-12-24") to mapOf("a" to 20 * minute, "b" to minute),
      ),
      ForegroundTime.perDay(events, now, zone),
    )
  }
}
