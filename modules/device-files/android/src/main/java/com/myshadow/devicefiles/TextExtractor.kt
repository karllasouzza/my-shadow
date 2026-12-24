package com.myshadow.devicefiles

import android.content.Context
import android.text.Html
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import java.io.InputStream
import java.io.Writer
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.Charset

data class ExtractedText(val text: String, val truncated: Boolean)

/** Tira o texto de um arquivo dentro do aparelho. O formato vem da extensão do nome. */
class TextExtractor(private val context: Context) {
  /** Depois de [maxMs], devolve o que já leu, para não ocupar o celular com um arquivo grande. */
  fun extract(name: String, input: InputStream, maxChars: Int, maxMs: Long): ExtractedText {
    val writer = LimitedWriter(maxChars, maxMs)
    try {
      when (val extension = name.substringAfterLast('.').lowercase()) {
        "pdf" -> writePdf(input, writer)
        "docx", "odt", "pptx", "xlsx" -> OfficeText.write(extension, input, writer)
        "html", "htm" -> writer.write(htmlToText(readPlain(input, maxChars)))
        in EXTENSIONS -> writer.write(readPlain(input, maxChars))
        else -> throw IllegalArgumentException("Unsupported file type")
      }
    } catch (_: LimitReached) {
      // O que coube já está no writer.
    }
    return ExtractedText(writer.toString(), writer.isFull)
  }

  private fun writePdf(input: InputStream, writer: Writer) {
    PDFBoxResourceLoader.init(context)
    val memory = MemoryUsageSetting.setupMixed(PDF_MEMORY_BYTES).setTempDir(context.cacheDir)
    PDDocument.load(input, memory).use { document ->
      PDFTextStripper().apply { endPage = MAX_PDF_PAGES }.writeText(document, writer)
    }
  }

  private fun readPlain(input: InputStream, maxChars: Int): String {
    // Um caractere ocupa até 4 bytes em UTF-8.
    val bytes = input.readUpTo(maxChars.toLong() * 4)
    return decode(bytes)
  }

  private fun htmlToText(html: String): String {
    val visible = html.replace(HTML_HIDDEN, " ")
    return Html.fromHtml(visible, Html.FROM_HTML_MODE_LEGACY).toString()
  }

  companion object {
    val EXTENSIONS =
      listOf("pdf", "docx", "odt", "pptx", "xlsx", "txt", "md", "csv", "html", "htm")

    private const val MAX_PDF_PAGES = 200
    private const val PDF_MEMORY_BYTES = 16L * 1024 * 1024
    private val HTML_HIDDEN =
      Regex("<(script|style)\\b.*?</\\1\\s*>", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))

    /** UTF-8 quando é válido; senão Windows-1252, comum em planilhas CSV brasileiras. */
    internal fun decode(bytes: ByteArray): String {
      val utf16 = when {
        bytes.startsWith(0xFF, 0xFE) -> Charsets.UTF_16LE
        bytes.startsWith(0xFE, 0xFF) -> Charsets.UTF_16BE
        else -> null
      }
      if (utf16 != null) return String(bytes, 2, bytes.size - 2, utf16)

      // O corte por tamanho pode partir o último caractere ao meio.
      for (cut in 0..minOf(3, bytes.size)) {
        try {
          val valid = ByteBuffer.wrap(bytes, 0, bytes.size - cut)
          return Charsets.UTF_8.newDecoder().decode(valid).toString().removePrefix("\uFEFF")
        } catch (_: CharacterCodingException) {
          // Tenta com um byte a menos.
        }
      }
      return String(bytes, Charset.forName("windows-1252"))
    }

    private fun ByteArray.startsWith(first: Int, second: Int) =
      size >= 2 && this[0] == first.toByte() && this[1] == second.toByte()
  }
}

internal class LimitReached : RuntimeException()

/** Interrompe a leitura quando já há texto suficiente, em vez de ler o arquivo até o fim. */
internal class LimitedWriter(private val limit: Int, maxMs: Long) : Writer() {
  private val text = StringBuilder()
  private val end = System.nanoTime() + maxMs * 1_000_000
  var isFull = false
    private set

  override fun write(buffer: CharArray, offset: Int, length: Int) {
    val room = limit - text.length
    text.append(buffer, offset, minOf(length, room))
    if (length > room || System.nanoTime() > end) {
      isFull = true
      throw LimitReached()
    }
  }

  override fun flush() = Unit
  override fun close() = Unit
  override fun toString() = text.toString()
}

internal fun InputStream.readUpTo(limit: Long): ByteArray {
  val output = java.io.ByteArrayOutputStream()
  val buffer = ByteArray(16 * 1024)
  while (output.size() < limit) {
    val count = read(buffer, 0, minOf(buffer.size.toLong(), limit - output.size()).toInt())
    if (count < 0) break
    output.write(buffer, 0, count)
  }
  return output.toByteArray()
}
