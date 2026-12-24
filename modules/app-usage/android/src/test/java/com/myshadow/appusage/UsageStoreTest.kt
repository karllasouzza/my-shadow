package com.myshadow.appusage

import java.time.LocalDate
import java.time.ZoneOffset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class UsageStoreTest {
  private class MemoryVault(var text: String? = null) : Vault {
    override fun read() = text
    override fun write(text: String) { this.text = text }
  }

  private val vault = MemoryVault()
  private fun open() = UsageStore(vault) { ZoneOffset.UTC }
  private val now = 1_798_100_000_000L

  private fun UsageStore.choose(more: List<String>, at: Long) =
    setConfig(listOf("insta"), more, 2, 3, true, 19, at)

  @Test
  fun `sem nada salvo, avisos proativos ficam desligados e o limite e dois minutos`() {
    assertEquals(UsageConfig(), open().config())
    assertFalse(open().config().remindersEnabled)
    assertEquals(2, open().config().scrollMinutes)
  }

  @Test
  fun `editar as escolhas nao zera a contagem de quem ja estava nelas`() {
    open().choose(listOf("livro"), now)
    open().choose(listOf("livro", "idioma"), now + 1000)
    assertEquals(mapOf("livro" to now, "idioma" to now + 1000), open().config().wantMore)
  }

  @Test
  fun `soma a rolagem do dia e nunca diminui o tempo na tela`() {
    val store = open()
    store.addScroll("insta", 5_000, 1, now)
    store.addScroll("insta", 7_000, 2, now)
    val day = LocalDate.ofEpochDay(now / 86_400_000)
    store.saveForeground(mapOf(day to mapOf("insta" to 90_000L)), now)
    store.saveForeground(mapOf(day to mapOf("insta" to 10_000L)), now)
    val entry = open().usage(1, now).getJSONObject(0)
    assertEquals(12, entry.getInt("scrollSeconds"))
    assertEquals(3, entry.getInt("videos"))
    assertEquals(90, entry.getInt("foregroundSeconds"))
  }

  @Test
  fun `so a primeira resposta vale`() {
    val store = open()
    val item = store.addIntervention(Intervention.KIND_SCROLL, "insta", now, minutes = 2)
    assertEquals(Intervention.SNOOZE, store.respond(item.id, Intervention.SNOOZE, now)?.response)
    assertNull(store.respond(item.id, Intervention.DISMISSED, now))
    assertEquals(Intervention.SNOOZE, open().interventions(5).single().response)
  }

  @Test
  fun `hoje nao vale ate a meia-noite`() {
    val store = open()
    store.muteToday("insta", now)
    assertTrue(store.isMuted("insta", now + 1000))
    assertFalse(store.isMuted("insta", now + 86_400_000))
  }

  @Test
  fun `arquivo ilegivel recomeca em vez de travar`() {
    vault.text = "não é json"
    assertEquals(UsageConfig(), open().config())
  }
}
