package com.myshadow.devicefiles

import android.content.ContentUris
import android.content.Context
import android.os.Build
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import java.io.FileNotFoundException

/** Documentos do armazenamento compartilhado, pelo índice que o próprio Android mantém. */
@RequiresApi(Build.VERSION_CODES.R)
class DeviceFiles(private val context: Context) {
  /** Os mais recentes primeiro. */
  fun list(): List<Map<String, Any>> {
    val name = MediaStore.Files.FileColumns.DISPLAY_NAME
    val extensions = TextExtractor.EXTENSIONS
    val files = mutableListOf<Map<String, Any>>()
    context.contentResolver.query(
      MediaStore.Files.getContentUri(VOLUME),
      arrayOf(
        MediaStore.Files.FileColumns._ID,
        name,
        MediaStore.Files.FileColumns.RELATIVE_PATH,
        MediaStore.Files.FileColumns.DATE_MODIFIED,
      ),
      // LIKE não diferencia maiúsculas em ASCII, então ".PDF" também entra.
      // Sem filtro de tamanho: o índice pode não ter o dos arquivos copiados pelo cabo.
      extensions.joinToString(" OR ") { "$name LIKE ?" },
      extensions.map { "%.$it" }.toTypedArray(),
      "${MediaStore.Files.FileColumns.DATE_MODIFIED} DESC",
    )?.use { cursor ->
      while (cursor.moveToNext()) {
        val folder = cursor.getString(2).orEmpty().trim('/')
        if (isHidden(folder)) continue
        files += mapOf(
          "id" to cursor.getLong(0).toString(),
          "name" to cursor.getString(1),
          "folder" to folder,
          "modifiedAt" to cursor.getLong(3) * 1000.0,
        )
      }
    }
    return files
  }

  fun readText(id: Long, maxChars: Int, maxMs: Long): ExtractedText {
    val uri = ContentUris.withAppendedId(MediaStore.Files.getContentUri(VOLUME), id)
    val resolver = context.contentResolver
    val name = resolver
      .query(uri, arrayOf(MediaStore.Files.FileColumns.DISPLAY_NAME), null, null, null)
      ?.use { if (it.moveToFirst()) it.getString(0) else null }
      ?: throw FileNotFoundException("The file is gone")
    val input = resolver.openInputStream(uri) ?: throw FileNotFoundException("The file is gone")
    return input.use { TextExtractor(context).extract(name, it, maxChars, maxMs) }
  }

  /** Pastas com ponto guardam cache e lixeira de outros apps, não documentos da pessoa. */
  private fun isHidden(folder: String) = folder.split('/').any { it.startsWith('.') }

  private companion object {
    const val VOLUME = "external"
  }
}
