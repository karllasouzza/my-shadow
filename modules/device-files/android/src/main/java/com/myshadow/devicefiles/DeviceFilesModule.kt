package com.myshadow.devicefiles

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import androidx.annotation.RequiresApi
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Ponte com o JavaScript, só de leitura. O contrato fica em shared/device-files. */
class DeviceFilesModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DeviceFiles")

    // As demais funções só podem ser chamadas quando isto é verdadeiro.
    Constant("isSupported") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.R }

    Function("hasAccess") { hasAccess() }

    AsyncFunction("openAccessSettings") { openAccessSettings() }

    AsyncFunction("list") Coroutine { ->
      withContext(Dispatchers.IO) {
        requireAccess()
        DeviceFiles(context).list()
      }
    }

    AsyncFunction("readText") Coroutine { id: String, maxChars: Int, maxMs: Int ->
      withContext(Dispatchers.IO) {
        requireAccess()
        try {
          val content = DeviceFiles(context).readText(id.toLong(), maxChars, maxMs.toLong())
          mapOf("text" to content.text, "truncated" to content.truncated)
        } catch (error: InvalidPasswordException) {
          throw ProtectedFileException()
        }
      }
    }
  }

  private fun hasAccess(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && Environment.isExternalStorageManager()

  private fun requireAccess() {
    if (!hasAccess()) throw NoFileAccessException()
  }

  @RequiresApi(Build.VERSION_CODES.R)
  private fun openAccessSettings() {
    val own = Uri.fromParts("package", context.packageName, null)
    val direct = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, own)
    // Nem todo fabricante abre direto na página do app.
    val found = direct.resolveActivity(context.packageManager) != null
    val intent = if (found) direct else Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)
    context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
}

// As mensagens não levam nome nem conteúdo de arquivo, porque podem ir para o log.
internal class NoFileAccessException :
  CodedException("ERR_NO_FILE_ACCESS", "All files access is off", null)

internal class ProtectedFileException :
  CodedException("ERR_PROTECTED_FILE", "The file needs a password", null)
