package expo.modules.ainative

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DeviceInfoTest {
  @get:Rule val folder = TemporaryFolder()

  @Test fun readsAvailableMemoryInBytes() {
    val meminfo = folder.newFile("meminfo")
    meminfo.writeText("MemTotal:        7635192 kB\nMemFree:  371608 kB\nMemAvailable:    1857568 kB\n")
    assertEquals(1857568.0 * 1024, readAvailableMemory(meminfo)!!, 0.0)
  }

  @Test fun hashesAFileLargerThanTheBuffer() {
    val file = folder.newFile("voice")
    file.writeBytes(ByteArray(1024 * 1024 + 1) { 'a'.code.toByte() })
    assertEquals("4a3f0c0c213adea174f9a3d4c13177315b588bdb2e9c1012d3d0bf0453ca0f6a", sha256Of(file))
  }

  @Test fun reportsNothingWhenUnreadable() {
    assertNull(readAvailableMemory(File(folder.root, "missing")))
    assertEquals(emptyList<Int>(), readCpuMaxFrequencies(File(folder.root, "missing")))
  }
}
