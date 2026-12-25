package com.myshadow.voicecall

import android.content.Context
import android.content.Intent
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class VoiceCallModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("VoiceCall")
    Events("onAction")

    OnCreate { VoiceCallService.onAction = { sendEvent("onAction", mapOf("action" to it)) } }
    OnDestroy {
      VoiceCallService.onAction = null
      appContext.reactContext?.let(::stop)
    }

    // Android only allows this with the app on the screen. There the service needs
    // no deadline to show its notice, so a call that ends at once does no harm.
    Function("start") { title: String ->
      context.startService(VoiceCallService.startIntent(context, title))
      Unit
    }
    Function("setPaused") { isPaused: Boolean -> VoiceCallService.setPaused(isPaused) }
    Function("stop") { stop(context) }
  }

  private fun stop(context: Context) {
    context.stopService(Intent(context, VoiceCallService::class.java))
  }
}
