package com.myshadow.appusage

import android.content.Context
import android.util.Log
import androidx.annotation.VisibleForTesting
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID
import java.util.concurrent.CopyOnWriteArraySet
import org.json.JSONArray
import org.json.JSONObject

data class UsageConfig(
  val wantLess: Set<String> = emptySet(),
  /** Pacote e quando foi escolhido. */
  val wantMore: Map<String, Long> = emptyMap(),
  val scrollMinutes: Int = 2,
  val forgottenDays: Int = 3,
  val remindersEnabled: Boolean = false,
  val reminderHour: Int = 19,
)

data class Intervention(
  val id: String,
  val kind: String,
  val packageName: String,
  val at: Long,
  val minutes: Int,
  val videos: Int,
  val days: Int,
  val suggestedPackage: String?,
  val response: String? = null,
  val respondedAt: Long? = null,
) {
  fun toJson(): JSONObject = JSONObject()
    .put("id", id)
    .put("kind", kind)
    .put("packageName", packageName)
    .put("at", at)
    .put("minutes", minutes)
    .put("videos", videos)
    .put("days", days)
    .put("suggestedPackage", suggestedPackage ?: JSONObject.NULL)
    .put("response", response ?: JSONObject.NULL)
    .put("respondedAt", respondedAt ?: JSONObject.NULL)

  companion object {
    const val KIND_SCROLL = "scroll"
    const val KIND_FORGOTTEN = "forgotten"

    const val LEAVE = "leave"
    const val SNOOZE = "snooze"
    const val MUTE_TODAY = "mute_today"
    const val OPEN_APP = "open_app"
    const val DISMISSED = "dismissed"

    fun fromJson(json: JSONObject) = Intervention(
      id = json.getString("id"),
      kind = json.getString("kind"),
      packageName = json.getString("packageName"),
      at = json.getLong("at"),
      minutes = json.optInt("minutes"),
      videos = json.optInt("videos"),
      days = json.optInt("days"),
      suggestedPackage = json.textOrNull("suggestedPackage"),
      response = json.textOrNull("response"),
      respondedAt = if (json.isNull("respondedAt")) null else json.getLong("respondedAt"),
    )
  }
}

private fun JSONObject.textOrNull(key: String): String? =
  if (isNull(key)) null else getString(key)

/** Tudo o que o módulo guarda, em um único arquivo cifrado fora do backup. */
class UsageStore(private val vault: Vault, private val zone: () -> ZoneId = ZoneId::systemDefault) {
  private val data: JSONObject = load()
  private var lastSaveAt = 0L
  val listeners = CopyOnWriteArraySet<(Intervention) -> Unit>()

  private fun load(): JSONObject = try {
    vault.read()?.let(::JSONObject) ?: JSONObject()
  } catch (error: Exception) {
    // Chave perdida ou arquivo corrompido: sem a chave o conteúdo é irrecuperável.
    Log.w(TAG, "Dados de uso ilegíveis; recomeçando", error)
    JSONObject()
  }

  private fun save() {
    lastSaveAt = System.currentTimeMillis()
    vault.write(data.toString())
  }

  // --- Aceite ---

  @get:Synchronized
  val consentVersion: Int
    get() = data.optInt("consentVersion", 0)

  @Synchronized
  fun setConsent(version: Int, now: Long) {
    data.put("consentVersion", version).put("consentAt", now)
    save()
  }

  // --- Escolhas ---

  @Synchronized
  fun config(): UsageConfig {
    val json = data.optJSONObject("config") ?: return UsageConfig()
    val defaults = UsageConfig()
    return UsageConfig(
      wantLess = json.optJSONArray("wantLess").strings().toSet(),
      wantMore = json.optJSONObject("wantMore").longs(),
      scrollMinutes = json.optInt("scrollMinutes", defaults.scrollMinutes),
      forgottenDays = json.optInt("forgottenDays", defaults.forgottenDays),
      remindersEnabled = json.optBoolean("remindersEnabled", defaults.remindersEnabled),
      reminderHour = json.optInt("reminderHour", defaults.reminderHour),
    )
  }

  @Synchronized
  fun setConfig(
    wantLess: List<String>,
    wantMore: List<String>,
    scrollMinutes: Int,
    forgottenDays: Int,
    remindersEnabled: Boolean,
    reminderHour: Int,
    now: Long,
  ) {
    val chosen = config().wantMore
    val since = JSONObject()
    wantMore.forEach { since.put(it, chosen[it] ?: now) }
    data.put(
      "config",
      JSONObject()
        .put("wantLess", JSONArray(wantLess.distinct()))
        .put("wantMore", since)
        .put("scrollMinutes", scrollMinutes.coerceIn(1, 120))
        .put("forgottenDays", forgottenDays.coerceIn(1, 60))
        .put("remindersEnabled", remindersEnabled)
        .put("reminderHour", reminderHour.coerceIn(0, 23)),
    )
    save()
  }

  // --- Rolagem e uso por dia ---

  /** Chamado a cada evento de rolagem, por isso só grava no disco de tempos em tempos. */
  @Synchronized
  fun addScroll(packageName: String, addedMs: Long, videos: Int, now: Long) {
    if (addedMs == 0L && videos == 0) return
    val entry = dayEntry(dayOf(now), packageName)
    entry.put("scrollMs", entry.optLong("scrollMs") + addedMs)
    entry.put("videos", entry.optInt("videos") + videos)
    if (now - lastSaveAt >= SAVE_EVERY_MS) save()
  }

  @Synchronized
  fun flush() = save()

  @Synchronized
  fun saveForeground(perDay: Map<LocalDate, Map<String, Long>>, now: Long) {
    for ((day, apps) in perDay) {
      for ((packageName, ms) in apps) {
        val entry = dayEntry(day, packageName)
        // O sistema apaga eventos antigos: uma leitura parcial não pode diminuir o dia.
        entry.put("foregroundMs", maxOf(entry.optLong("foregroundMs"), ms))
      }
    }
    dropOldDays(now)
    save()
  }

  /** Uso dos últimos [days] dias, contando hoje. */
  @Synchronized
  fun usage(days: Int, now: Long): JSONArray {
    val first = dayOf(now).minusDays(days - 1L)
    val result = JSONArray()
    val all = data.optJSONObject("days") ?: return result
    for (day in all.keys().asSequence().sorted()) {
      if (LocalDate.parse(day) < first) continue
      val apps = all.getJSONObject(day)
      for (packageName in apps.keys()) {
        val entry = apps.getJSONObject(packageName)
        result.put(
          JSONObject()
            .put("day", day)
            .put("packageName", packageName)
            .put("foregroundSeconds", entry.optLong("foregroundMs") / 1000)
            .put("scrollSeconds", entry.optLong("scrollMs") / 1000)
            .put("videos", entry.optInt("videos")),
        )
      }
    }
    return result
  }

  private fun dayOf(now: Long): LocalDate =
    Instant.ofEpochMilli(now).atZone(zone()).toLocalDate()

  private fun dayEntry(day: LocalDate, packageName: String): JSONObject {
    val days = data.child("days")
    return days.child(day.toString()).child(packageName)
  }

  private fun dropOldDays(now: Long) {
    val days = data.optJSONObject("days") ?: return
    val oldest = dayOf(now).minusDays(KEEP_DAYS)
    days.keys().asSequence().toList()
      .filter { LocalDate.parse(it) < oldest }
      .forEach(days::remove)
  }

  // --- Último uso dos apps que a pessoa quer usar mais ---

  @Synchronized
  fun mergeLastUsed(seen: Map<String, Long>): Map<String, Long> {
    val json = data.child("lastUsed")
    seen.forEach { (name, at) -> json.put(name, maxOf(json.optLong(name), at)) }
    save()
    return json.longs()
  }

  // --- Avisos ---

  @Synchronized
  fun isMuted(packageName: String, now: Long): Boolean =
    now < data.child("mutedUntil").optLong(packageName)

  @Synchronized
  fun muteToday(packageName: String, now: Long) {
    val midnight = dayOf(now).plusDays(1).atStartOfDay(zone()).toInstant().toEpochMilli()
    data.child("mutedUntil").put(packageName, midnight)
    save()
  }

  fun addIntervention(
    kind: String,
    packageName: String,
    now: Long,
    minutes: Int = 0,
    videos: Int = 0,
    days: Int = 0,
    suggestedPackage: String? = null,
  ): Intervention {
    val item = Intervention(
      UUID.randomUUID().toString(), kind, packageName, now, minutes, videos, days, suggestedPackage,
    )
    synchronized(this) {
      val all = interventionArray()
      all.put(item.toJson())
      while (all.length() > KEEP_INTERVENTIONS) all.remove(0)
      save()
    }
    listeners.forEach { it(item) }
    return item
  }

  /** A primeira resposta vale: fechar a notificação depois de responder não a troca. */
  fun respond(id: String, response: String, now: Long): Intervention? {
    val updated = synchronized(this) {
      val all = interventionArray()
      val index = (0 until all.length()).firstOrNull { all.getJSONObject(it).getString("id") == id }
        ?: return null
      val current = Intervention.fromJson(all.getJSONObject(index))
      if (current.response != null) return null
      current.copy(response = response, respondedAt = now).also {
        all.put(index, it.toJson())
        save()
      }
    }
    listeners.forEach { it(updated) }
    return updated
  }

  /** Do mais recente para o mais antigo. */
  @Synchronized
  fun interventions(limit: Int): List<Intervention> {
    val all = interventionArray()
    return (all.length() - 1 downTo 0).take(limit)
      .map { Intervention.fromJson(all.getJSONObject(it)) }
  }

  @Synchronized
  fun lastReminded(): Map<String, Long> = interventions(KEEP_INTERVENTIONS)
    .filter { it.kind == Intervention.KIND_FORGOTTEN }
    .groupBy { it.packageName }
    .mapValues { (_, items) -> items.maxOf { it.at } }

  private fun interventionArray(): JSONArray =
    data.optJSONArray("interventions") ?: JSONArray().also { data.put("interventions", it) }

  /** Apaga o histórico; as escolhas e o aceite ficam. */
  @Synchronized
  fun clearHistory() {
    listOf("days", "interventions", "lastUsed", "mutedUntil").forEach(data::remove)
    save()
  }

  companion object {
    private const val TAG = "AppUsage"
    private const val SAVE_EVERY_MS = 30_000L
    private const val KEEP_DAYS = 90L
    private const val KEEP_INTERVENTIONS = 500

    @Volatile
    private var instance: UsageStore? = null

    fun get(context: Context): UsageStore = instance ?: synchronized(this) {
      instance ?: UsageStore(
        // noBackupFilesDir: o Android não copia esta pasta para o Google Drive.
        EncryptedFile(File(context.applicationContext.noBackupFilesDir, "app-usage.bin")),
      ).also { instance = it }
    }

    /** O cofre de chaves do Android não existe nos testes locais. */
    @VisibleForTesting
    internal fun replace(store: UsageStore?) {
      instance = store
    }

    private fun JSONObject.child(key: String): JSONObject =
      optJSONObject(key) ?: JSONObject().also { put(key, it) }

    private fun JSONObject?.longs(): Map<String, Long> =
      this?.keys()?.asSequence()?.associateWith { getLong(it) } ?: emptyMap()

    private fun JSONArray?.strings(): List<String> =
      this?.let { array -> List(array.length()) { array.getString(it) } } ?: emptyList()
  }
}
