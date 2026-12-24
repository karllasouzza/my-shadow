package com.myshadow.appusage

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import androidx.core.graphics.drawable.toBitmap
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

class InstalledApps(private val context: Context) {
  private val packages = context.packageManager

  fun list(): JSONArray {
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val apps = packages.queryIntentActivities(launcher, 0)
      .map { it.activityInfo.packageName to it.loadLabel(packages).toString() }
      .distinctBy { it.first }
      .filter { it.first != context.packageName }
      .sortedBy { it.second.lowercase() }
    return JSONArray(
      apps.map { (name, label) -> JSONObject().put("packageName", name).put("label", label) },
    )
  }

  fun label(packageName: String): String = try {
    packages.getApplicationLabel(packages.getApplicationInfo(packageName, 0)).toString()
  } catch (_: PackageManager.NameNotFoundException) {
    packageName
  }

  fun launchIntent(packageName: String): Intent? = packages.getLaunchIntentForPackage(packageName)

  fun iconUri(packageName: String): String? = try {
    val version = packages.getPackageInfo(packageName, 0).lastUpdateTime
    val folder = File(context.cacheDir, "app-icons").apply { mkdirs() }
    val file = File(folder, "$packageName-$version.png")
    if (!file.exists()) {
      val bitmap = packages.getApplicationIcon(packageName).toBitmap(ICON_PX, ICON_PX)
      file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
    Uri.fromFile(file).toString()
  } catch (_: PackageManager.NameNotFoundException) {
    null
  }

  private companion object {
    const val ICON_PX = 144
  }
}
