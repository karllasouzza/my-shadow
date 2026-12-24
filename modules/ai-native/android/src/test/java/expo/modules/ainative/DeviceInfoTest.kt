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

  @Test fun reportsNothingWhenUnreadable() {
    assertNull(readAvailableMemory(File(folder.root, "missing")))
    assertEquals(emptyList<Int>(), readCpuMaxFrequencies(File(folder.root, "missing")))
  }
}
