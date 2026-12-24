package com.myshadow.savefile

import android.app.Activity
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Bridge to JavaScript. The contract is in shared/save-file. */
class SaveFileModule : Module() {
  private lateinit var picker: AppContextActivityResultLauncher<String, Uri?>

  override fun definition() = ModuleDefinition {
    Name("SaveFile")

    RegisterActivityContracts {
      picker = registerForActivityResult(NewTextFile())
    }

    // The text goes straight to the chosen place, with no readable copy in the app.
    AsyncFunction("saveText") Coroutine { name: String, text: String ->
      val target = picker.launch(name) ?: return@Coroutine false
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      withContext(Dispatchers.IO) {
        try {
          writeText(context.contentResolver, target, text)
        } catch (error: Exception) {
          throw NotSavedException(error)
        }
      }
      true
    }
  }
}

/** Android's own "save as" screen, which needs no permission. Takes the suggested name. */
internal class NewTextFile : AppContextActivityResultContract<String, Uri?> {
  override fun createIntent(context: Context, input: String): Intent =
    Intent(Intent.ACTION_CREATE_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType("text/plain")
      .putExtra(Intent.EXTRA_TITLE, input)

  /** Null when the person gave up. */
  override fun parseResult(input: String, resultCode: Int, intent: Intent?): Uri? =
    intent?.data.takeIf { resultCode == Activity.RESULT_OK }
}

/** Android creates the file before anything is written, so a failure removes it. */
internal fun writeText(resolver: ContentResolver, target: Uri, text: String) {
  try {
    // "t" also empties a file that the person chose to replace.
    val output = resolver.openOutputStream(target, "wt") ?: throw IOException("No output stream")
    output.use { it.write(text.toByteArray()) }
  } catch (error: Exception) {
    runCatching { DocumentsContract.deleteDocument(resolver, target) }
    throw error
  }
}

// Without the name or the text of the file, because the message may go to the log.
internal class NotSavedException(cause: Throwable) :
  CodedException("ERR_NOT_SAVED", "The file could not be written", cause)
