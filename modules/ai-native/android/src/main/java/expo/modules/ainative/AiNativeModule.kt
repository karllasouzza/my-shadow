package expo.modules.ainative

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class AiNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AiNative")

    Function("getAvailableMemory") { readAvailableMemory(File("/proc/meminfo")) }
    Function("getCpuMaxFrequencies") { readCpuMaxFrequencies(File("/sys/devices/system/cpu")) }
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
