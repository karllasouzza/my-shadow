package com.myshadow.devicefiles

import android.util.Xml
import java.io.IOException
import java.io.InputStream
import java.io.Writer
import java.util.zip.ZipInputStream
import org.xmlpull.v1.XmlPullParser

/** Texto de arquivos do Office e do LibreOffice, que são arquivos XML dentro de um ZIP. */
internal object OfficeText {
  /** Um ZIP pequeno pode se expandir até acabar com a memória do celular. */
  private const val MAX_UNZIPPED_BYTES = 32L * 1024 * 1024
  private const val MAX_COLUMNS = 100

  private val PARTS = mapOf(
    "docx" to Regex("word/document\\.xml"),
    "odt" to Regex("content\\.xml"),
    "pptx" to Regex("ppt/slides/slide(\\d+)\\.xml"),
    "xlsx" to Regex("xl/(?:sharedStrings|worksheets/sheet(\\d+))\\.xml"),
  )

  fun write(extension: String, input: InputStream, writer: Writer) {
    val pattern = PARTS.getValue(extension)
    val parts = unzip(input, pattern)
    val inOrder = parts.toList()
      .sortedBy { (name, _) -> pattern.matchEntire(name)?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0 }
    when (extension) {
      "xlsx" -> {
        val strings = parts["xl/sharedStrings.xml"]?.let(::sharedStrings).orEmpty()
        inOrder.filter { (name, _) -> name != "xl/sharedStrings.xml" }
          .forEach { (_, xml) -> writeSheet(xml, strings, writer) }
      }
      // No LibreOffice o texto fica direto no parágrafo; no Office, em elementos "t".
      "odt" -> writeParagraphs(inOrder.single().second, setOf("p", "h"), writer)
      else -> inOrder.forEach { (_, xml) -> writeParagraphs(xml, setOf("t"), writer) }
    }
  }

  private fun unzip(input: InputStream, pattern: Regex): Map<String, ByteArray> {
    val parts = mutableMapOf<String, ByteArray>()
    var room = MAX_UNZIPPED_BYTES
    val zip = ZipInputStream(input)
    while (true) {
      val entry = zip.nextEntry ?: break
      if (!pattern.matches(entry.name)) continue
      val bytes = zip.readUpTo(room + 1)
      room -= bytes.size
      if (room < 0) throw IOException("The file is too big")
      parts[entry.name] = bytes
    }
    if (parts.isEmpty()) throw IOException("The file has no document inside")
    return parts
  }

  private fun parse(xml: ByteArray, onEvent: (event: Int, parser: XmlPullParser) -> Unit) {
    val parser = Xml.newPullParser()
    parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, true)
    parser.setInput(xml.inputStream(), null)
    while (parser.next() != XmlPullParser.END_DOCUMENT) onEvent(parser.eventType, parser)
  }

  private fun writeParagraphs(xml: ByteArray, textIn: Set<String>, writer: Writer) {
    var depth = 0
    parse(xml) { event, parser ->
      when (event) {
        XmlPullParser.START_TAG -> when (parser.name) {
          in textIn -> depth++
          "tab" -> writer.write("\t")
          "br", "line-break" -> writer.write("\n")
          "s" -> if (depth > 0) writer.write(" ")
        }
        XmlPullParser.TEXT -> if (depth > 0) writer.write(parser.text)
        XmlPullParser.END_TAG -> {
          if (parser.name in textIn) depth--
          if (parser.name == "p" || parser.name == "h") writer.write("\n")
        }
      }
    }
  }

  private fun sharedStrings(xml: ByteArray): List<String> {
    val strings = mutableListOf<String>()
    val current = StringBuilder()
    var inText = false
    parse(xml) { event, parser ->
      when (event) {
        XmlPullParser.START_TAG -> when (parser.name) {
          "si" -> current.clear()
          "t" -> inText = true
        }
        XmlPullParser.TEXT -> if (inText) current.append(parser.text)
        XmlPullParser.END_TAG -> when (parser.name) {
          "si" -> strings += current.toString()
          "t" -> inText = false
        }
      }
    }
    return strings
  }

  /** Uma linha de texto por linha da planilha, com células vazias no lugar para manter as colunas. */
  private fun writeSheet(xml: ByteArray, strings: List<String>, writer: Writer) {
    val cells = mutableListOf<String>()
    val value = StringBuilder()
    var column = 0
    var type: String? = null
    var inValue = false
    parse(xml) { event, parser ->
      when (event) {
        XmlPullParser.START_TAG -> when (parser.name) {
          "row" -> cells.clear()
          "c" -> {
            column = columnOf(parser.getAttributeValue(null, "r")) ?: cells.size
            type = parser.getAttributeValue(null, "t")
            value.clear()
          }
          "v", "t" -> inValue = true
        }
        XmlPullParser.TEXT -> if (inValue) value.append(parser.text)
        XmlPullParser.END_TAG -> when (parser.name) {
          "v", "t" -> inValue = false
          "c" -> if (value.isNotEmpty() && column < MAX_COLUMNS) {
            while (cells.size < column) cells += ""
            val text = value.toString()
            cells += if (type == "s") strings.getOrNull(text.toInt()).orEmpty() else text
          }
          "row" -> if (cells.isNotEmpty()) writer.write(cells.joinToString(" | ") + "\n")
        }
      }
    }
    writer.write("\n")
  }

  /** "C7" → 2 */
  private fun columnOf(reference: String?): Int? {
    val letters = reference?.takeWhile { it in 'A'..'Z' }.orEmpty()
    if (letters.isEmpty() || letters.length > 3) return null
    return letters.fold(0) { total, letter -> total * 26 + (letter - 'A' + 1) } - 1
  }
}
