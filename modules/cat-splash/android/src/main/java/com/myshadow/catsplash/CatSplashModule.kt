package com.myshadow.catsplash

import android.content.res.Resources
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Picks the opening screen theme of the next launches. Android only allows this
 * from version 13; before it, the screen keeps the black cat. The themes are
 * written by plugins/with-cat-splash.js.
 */
class CatSplashModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CatSplash")

    Function("setLook") { look: String? ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
        val theme = look?.let {
          activity.resources.getIdentifier("Theme.App.SplashScreen.$it", "style", activity.packageName)
        } ?: Resources.ID_NULL
        activity.runOnUiThread { activity.splashScreen.setSplashScreenTheme(theme) }
      }
    }
  }
}
