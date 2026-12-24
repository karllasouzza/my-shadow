package expo.modules.ainative

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Encrypts large files with AES-256-GCM.
 *
 * Each file has its own random key, wrapped by [masterKey]: the Android Keystore
 * is too slow to process tens of megabytes itself. The content is split into
 * chunks so that decrypting never holds the whole file in memory, and each chunk
 * authenticates the header, its position and whether it is the last one.
 */
internal class FileVault(private val masterKey: () -> SecretKey) {
  private val random = SecureRandom()

  /** Replaces [target] only after everything was written. */
  fun encrypt(source: File, target: File, header: String) {
    val partial = File(target.path + ".partial")
    try {
      val fileKey = ByteArray(32).also(random::nextBytes)
      val prefix = ByteArray(NONCE_PREFIX_BYTES).also(random::nextBytes)
      val wrap = Cipher.getInstance(ALGORITHM).apply { init(Cipher.ENCRYPT_MODE, masterKey()) }
      val wrappedKey = wrap.doFinal(fileKey)
      val headerBytes = header.toByteArray()
      val aad = digest(headerBytes)
      val key = SecretKeySpec(fileKey, "AES")

      FileOutputStream(partial).use { file ->
        val out = DataOutputStream(file.buffered(CHUNK_BYTES))
        out.write(MAGIC)
        out.writeBlock(headerBytes)
        out.writeBlock(wrap.iv)
        out.writeBlock(wrappedKey)
        out.write(prefix)

        source.inputStream().use { input ->
          var remaining = source.length()
          var index = 0
          val buffer = ByteArray(CHUNK_BYTES)
          do {
            val size = minOf(remaining, CHUNK_BYTES.toLong()).toInt()
            DataInputStream(input).readFully(buffer, 0, size)
            remaining -= size
            val cipher = chunkCipher(Cipher.ENCRYPT_MODE, key, prefix, index++, remaining == 0L, aad)
            out.writeBlock(cipher.doFinal(buffer, 0, size))
          } while (remaining > 0)
        }
        out.flush()
        file.fd.sync()
      }
      if (!partial.renameTo(target)) throw IOException("Could not replace ${target.name}")
    } finally {
      partial.delete()
    }
  }

  /** Returns the header. Deletes [target] when the content is not authentic. */
  fun decrypt(source: File, target: File): String {
    try {
      DataInputStream(source.inputStream().buffered(CHUNK_BYTES)).use { input ->
        val headerBytes = input.readHeaderBytes()
        val iv = input.readBlock(MAX_KEY_BLOCK_BYTES)
        val wrappedKey = input.readBlock(MAX_KEY_BLOCK_BYTES)
        val prefix = ByteArray(NONCE_PREFIX_BYTES).also(input::readFully)
        val unwrap = Cipher.getInstance(ALGORITHM).apply {
          init(Cipher.DECRYPT_MODE, masterKey(), GCMParameterSpec(TAG_BITS, iv))
        }
        val key = SecretKeySpec(unwrap.doFinal(wrappedKey), "AES")
        val aad = digest(headerBytes)

        target.outputStream().use { out ->
          var index = 0
          do {
            val chunk = input.readBlock(CHUNK_BYTES + TAG_BITS / 8)
            input.mark(1)
            val last = input.read() == -1
            if (!last) input.reset()
            out.write(chunkCipher(Cipher.DECRYPT_MODE, key, prefix, index++, last, aad).doFinal(chunk))
          } while (!last)
        }
        // Lets the caller know which files were used last
        source.setLastModified(System.currentTimeMillis())
        return String(headerBytes)
      }
    } catch (error: Exception) {
      target.delete()
      throw error
    }
  }

  /** The header is only authenticated by [decrypt]. */
  fun readHeader(source: File): String =
    DataInputStream(source.inputStream().buffered()).use { String(it.readHeaderBytes()) }

  private fun chunkCipher(
    mode: Int, key: SecretKey, prefix: ByteArray, index: Int, last: Boolean, aad: ByteArray,
  ): Cipher {
    val nonce = ByteBuffer.allocate(NONCE_PREFIX_BYTES + 5)
      .put(prefix).putInt(index).put(if (last) 1 else 0).array()
    return Cipher.getInstance(ALGORITHM).apply {
      init(mode, key, GCMParameterSpec(TAG_BITS, nonce))
      updateAAD(aad)
    }
  }

  private fun digest(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes)

  private fun DataInputStream.readHeaderBytes(): ByteArray {
    val magic = ByteArray(MAGIC.size).also(::readFully)
    if (!magic.contentEquals(MAGIC)) throw IOException("Not a vault file")
    return readBlock(MAX_HEADER_BYTES)
  }

  private fun DataInputStream.readBlock(maxBytes: Int): ByteArray {
    val size = readInt()
    if (size < 0 || size > maxBytes) throw IOException("Invalid block size")
    return ByteArray(size).also(::readFully)
  }

  private fun DataOutputStream.writeBlock(bytes: ByteArray) {
    writeInt(bytes.size)
    write(bytes)
  }

  private companion object {
    const val ALGORITHM = "AES/GCM/NoPadding"
    const val TAG_BITS = 128
    const val CHUNK_BYTES = 1 shl 20
    const val NONCE_PREFIX_BYTES = 7
    const val MAX_HEADER_BYTES = 4096
    const val MAX_KEY_BLOCK_BYTES = 64
    val MAGIC = "MSKV1".toByteArray()
  }
}
