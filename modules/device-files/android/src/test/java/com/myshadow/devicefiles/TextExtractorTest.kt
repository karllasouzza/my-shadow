package com.myshadow.devicefiles

import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.encryption.AccessPermission
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import com.tom_roush.pdfbox.pdmodel.encryption.StandardProtectionPolicy
import com.tom_roush.pdfbox.pdmodel.font.PDType1Font
import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class TextExtractorTest {
  private val context = RuntimeEnvironment.getApplication()

  private fun extract(name: String, bytes: ByteArray, maxChars: Int = 10_000, maxMs: Long = 60_000) =
    TextExtractor(context).extract(name, bytes.inputStream(), maxChars, maxMs)

  private fun zip(vararg entries: Pair<String, String>): ByteArray {
    val output = ByteArrayOutputStream()
    ZipOutputStream(output).use { zip ->
      for ((name, content) in entries) {
        zip.putNextEntry(ZipEntry(name))
        zip.write(content.toByteArray())
        zip.closeEntry()
      }
    }
    return output.toByteArray()
  }

  private fun pdf(password: String? = null, vararg pages: String): ByteArray {
    PDFBoxResourceLoader.init(context)
    val output = ByteArrayOutputStream()
    PDDocument().use { document ->
      for (text in pages) {
        val page = PDPage()
        document.addPage(page)
        PDPageContentStream(document, page).use { content ->
          content.beginText()
          content.setFont(PDType1Font.HELVETICA, 12f)
          content.newLineAtOffset(72f, 700f)
          content.showText(text)
          content.endText()
        }
      }
      if (password != null) {
        document.protect(StandardProtectionPolicy("dono", password, AccessPermission()))
      }
      document.save(output)
    }
    return output.toByteArray()
  }

  @Test
  fun `le todas as paginas do PDF com acentos`() {
    val result = extract("Contrato.PDF", pdf(null, "Contrato de locação", "Multa de três aluguéis"))
    assertTrue(result.text.contains("Contrato de locação"))
    assertTrue(result.text.contains("Multa de três aluguéis"))
    assertFalse(result.truncated)
  }

  @Test
  fun `avisa quando o PDF tem senha`() {
    assertThrows(InvalidPasswordException::class.java) {
      extract("extrato.pdf", pdf("1234", "saldo"))
    }
  }

  @Test
  fun `para no limite e diz que cortou`() {
    val pdf = extract("a.pdf", pdf(null, "abcdefghij"), maxChars = 4)
    assertEquals(ExtractedText("abcd", true), pdf)
    val slow = extract("a.pdf", pdf(null, "um", "dois", "três"), maxMs = 0)
    assertTrue(slow.truncated)
    assertFalse(slow.text.contains("três"))
    assertEquals(ExtractedText("abcd", true), extract("a.txt", "abcdefghij".toByteArray(), 4))
    assertEquals(ExtractedText("abcd", false), extract("a.txt", "abcd".toByteArray(), 4))
  }

  @Test
  fun `le paragrafos do Word`() {
    val xml = """<w:document xmlns:w="w"><w:body>
      <w:p><w:r><w:t>Reunião </w:t></w:r><w:r><w:t>de sexta</w:t></w:r></w:p>
      <w:p><w:r><w:instrText>PAGE</w:instrText><w:t>Pauta</w:t></w:r></w:p>
    </w:body></w:document>"""
    assertEquals(
      "Reunião de sexta\nPauta\n",
      extract("ata.docx", zip("word/styles.xml" to "<a/>", "word/document.xml" to xml)).text,
    )
  }

  @Test
  fun `le paragrafos do LibreOffice`() {
    val xml = """<o:c xmlns:o="o" xmlns:text="t"><text:h>Título</text:h>
      <text:p>uma<text:s/><text:span>frase</text:span></text:p></o:c>"""
    assertEquals("Título\numa frase\n", extract("a.odt", zip("content.xml" to xml)).text)
  }

  @Test
  fun `le os slides na ordem dos numeros`() {
    fun slide(text: String) = """<p:sld xmlns:p="p" xmlns:a="a"><a:p><a:r><a:t>$text</a:t></a:r></a:p></p:sld>"""
    val file = zip(
      "ppt/slides/slide10.xml" to slide("dez"),
      "ppt/slides/slide2.xml" to slide("dois"),
      "ppt/slides/slide1.xml" to slide("um"),
    )
    assertEquals("um\ndois\ndez\n", extract("aula.pptx", file).text)
  }

  @Test
  fun `le a planilha mantendo as colunas`() {
    val strings = "<sst><si><t>Mês</t></si><si><r><t>Alu</t></r><r><t>guel</t></r></si></sst>"
    val sheet = """<worksheet><sheetData>
      <row><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>
      <row><c r="A2" t="inlineStr"><is><t>março</t></is></c><c r="B2"/><c r="C2"><f>1+1</f><v>1500.5</v></c></row>
    </sheetData></worksheet>"""
    // A planilha pode vir antes da tabela de textos dentro do arquivo.
    val file = zip("xl/worksheets/sheet1.xml" to sheet, "xl/sharedStrings.xml" to strings)
    assertEquals("Mês |  | Aluguel\nmarço |  | 1500.5\n\n", extract("gastos.xlsx", file).text)
  }

  @Test
  fun `le CSV salvo em Windows-1252 e texto cortado no meio de um caractere`() {
    val csv = "Descrição;Preço".toByteArray(charset("windows-1252"))
    assertEquals("Descrição;Preço", extract("gastos.csv", csv).text)
    assertEquals("aç", TextExtractor.decode("açã".toByteArray().copyOf(4)))
    assertEquals("oi", TextExtractor.decode(byteArrayOf(-1, -2) + "oi".toByteArray(Charsets.UTF_16LE)))
  }

  @Test
  fun `tira codigo e marcas do HTML`() {
    val html = "<style>p{color:red}</style><p>Ol&aacute;</p><script>\nvar a = '<b>';\n</script>"
    assertEquals("Olá", extract("nota.html", html.toByteArray()).text.trim())
  }
}
