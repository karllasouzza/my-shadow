package expo.modules.ainative

import java.io.File
import java.io.RandomAccessFile
import javax.crypto.spec.SecretKeySpec
import kotlin.random.Random
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

private const val MB = 1 shl 20

class FileVaultTest {
  @get:Rule val folder = TemporaryFolder()

  private val vault = FileVault { SecretKeySpec(ByteArray(32) { 7 }, "AES") }
  private val plain by lazy { folder.newFile("plain") }
  private val sealed by lazy { File(folder.root, "sealed") }
  private val opened by lazy { File(folder.root, "opened") }

  @Test fun roundTripsEverySize() {
    for (size in listOf(0, 1, MB - 1, MB, MB + 1, 64 * MB)) {
      val content = Random(size).nextBytes(size)
      plain.writeBytes(content)
      vault.encrypt(plain, sealed, "header $size")
      assertEquals("header $size", vault.readHeader(sealed))
      assertEquals("header $size", vault.decrypt(sealed, opened))
      assertArrayEquals(content, opened.readBytes())
    }
  }

  @Test fun hidesContentAndRejectsTampering() {
    val phrase = "Hoje eu quase chorei no trabalho"
    plain.writeText(phrase.repeat(100_000))
    vault.encrypt(plain, sealed, "{}")
    val bytes = sealed.readBytes()
    assertFalse(String(bytes, Charsets.ISO_8859_1).contains(phrase))

    // flipped byte in the header, in the middle and at the end
    for (position in listOf(9, bytes.size / 2, bytes.size - 1)) {
      sealed.writeBytes(bytes.copyOf().also { it[position] = (it[position].toInt() xor 1).toByte() })
      assertRejected()
    }
    // last chunk missing: 5 magic, 4+2 header, 4+12 iv, 4+48 key, 7 prefix, then chunks of 4+1 MB+16
    val firstChunkEnd = 86L + 4 + MB + 16
    sealed.writeBytes(bytes)
    RandomAccessFile(sealed, "rw").use { it.setLength(firstChunkEnd) }
    assertRejected()

    // two chunks swapped
    val a = bytes.copyOfRange(86, firstChunkEnd.toInt())
    val b = bytes.copyOfRange(firstChunkEnd.toInt(), firstChunkEnd.toInt() + a.size)
    sealed.writeBytes(bytes.copyOf(86) + b + a + bytes.copyOfRange(86 + 2 * a.size, bytes.size))
    assertRejected()
  }

  @Test fun keepsPreviousFileWhenWriteFails() {
    plain.writeText("primeira versão")
    vault.encrypt(plain, sealed, "1")

    assertThrows(Exception::class.java) { vault.encrypt(File(folder.root, "missing"), sealed, "2") }

    assertEquals("1", vault.decrypt(sealed, opened))
    assertEquals("primeira versão", opened.readText())
    assertFalse(File(sealed.path + ".partial").exists())
  }

  @Test fun marksAsUsedWhenRead() {
    plain.writeText("texto")
    vault.encrypt(plain, sealed, "{}")
    sealed.setLastModified(1000)
    vault.readHeader(sealed)
    assertEquals(1000, sealed.lastModified())
    vault.decrypt(sealed, opened)
    assertTrue(sealed.lastModified() > System.currentTimeMillis() - 60_000)
  }

  @Test fun rejectsAnotherKey() {
    plain.writeText("segredo")
    vault.encrypt(plain, sealed, "{}")
    val other = FileVault { SecretKeySpec(ByteArray(32) { 8 }, "AES") }
    assertThrows(Exception::class.java) { other.decrypt(sealed, opened) }
    assertFalse(opened.exists())
  }

  private fun assertRejected() {
    assertThrows(Exception::class.java) { vault.decrypt(sealed, opened) }
    assertFalse("nothing readable may remain", opened.exists())
    assertTrue(sealed.exists())
  }
}
