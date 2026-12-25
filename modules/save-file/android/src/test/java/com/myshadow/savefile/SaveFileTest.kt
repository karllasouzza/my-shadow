package com.myshadow.savefile

import android.app.Activity
import android.content.Intent
import android.net.Uri
import java.io.ByteArrayOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class SaveFileTest {
  private val context = RuntimeEnvironment.getApplication()
  private val target = Uri.parse("content://com.example.documents/document/1")

  @Test fun asksWhereToSaveSuggestingTheName() {
    val intent = NewTextFile().createIntent(context, "Conversa.txt")
    assertEquals(Intent.ACTION_CREATE_DOCUMENT, intent.action)
    assertEquals("text/plain", intent.type)
    assertEquals("Conversa.txt", intent.getStringExtra(Intent.EXTRA_TITLE))
  }

  @Test fun givingUpIsNotAFile() {
    val contract = NewTextFile()
    assertNull(contract.parseResult("a", Activity.RESULT_CANCELED, null))
    assertEquals(target, contract.parseResult("a", Activity.RESULT_OK, Intent().setData(target)))
  }

  @Test fun writesTheWholeTextAsUtf8() {
    val written = ByteArrayOutputStream()
    shadowOf(context.contentResolver).registerOutputStream(target, written)
    val text = "Não sei, só sei que foi assim 🐈‍⬛\n".repeat(50_000)
    writeText(context.contentResolver, target, text)
    assertEquals(text, written.toString("UTF-8"))
  }

  @Test fun saysWhenItCouldNotWrite() {
    shadowOf(context.contentResolver).registerOutputStreamSupplier(target) {
      throw IllegalStateException("disk full")
    }
    assertThrows(IllegalStateException::class.java) {
      writeText(context.contentResolver, target, "texto")
    }
  }
}
