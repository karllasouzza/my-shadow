package expo.modules.ainative

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

class AiNativeModule : Module() {
  private val vault = FileVault(::keystoreKey)

  override fun definition() = ModuleDefinition {
    Name("AiNative")

    Function("getAvailableMemory") { readAvailableMemory(File("/proc/meminfo")) }
    Function("getCpuMaxFrequencies") { readCpuMaxFrequencies(File("/sys/devices/system/cpu")) }

    AsyncFunction("encryptFile") { source: String, target: String, header: String ->
      vault.encrypt(File(source), File(target), header)
    }
    AsyncFunction("decryptFile") { source: String, target: String ->
      vault.decrypt(File(source), File(target))
        // Lets the caller know which files were used last
        .also { File(source).setLastModified(System.currentTimeMillis()) }
    }
    AsyncFunction("readFileHeader") { source: String -> vault.readHeader(File(source)) }
  }
}

/** Never leaves the device; if Android discards it, the old files can't be opened. */
private fun keystoreKey(): SecretKey {
  val alias = "ai-file-vault"
  val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  (store.getKey(alias, null) as? SecretKey)?.let { return it }

  val purposes = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
  return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
    init(
      KeyGenParameterSpec.Builder(alias, purposes)
        .setKeySize(256)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build(),
    )
    generateKey()
  }
}

/** Bytes the system can hand out without swapping, or null when unreadable. */
internal fun readAvailableMemory(meminfo: File): Double? = runCatching {
  meminfo.useLines { lines ->
    lines.firstOrNull { it.startsWith("MemAvailable:") }
      ?.split(Regex("\\s+"))?.get(1)?.toDouble()?.times(1024)
  }
}.getOrNull()

/** Maximum frequency of each core in kHz; empty when any core is unreadable. */
internal fun readCpuMaxFrequencies(cpuRoot: File): List<Int> = runCatching {
  (0 until Runtime.getRuntime().availableProcessors()).map { core ->
    File(cpuRoot, "cpu$core/cpufreq/cpuinfo_max_freq").readText().trim().toInt()
  }
}.getOrDefault(emptyList())
