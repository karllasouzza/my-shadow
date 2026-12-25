package com.myshadow.voicecall

import android.app.Activity
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.os.Build
import android.util.Rational
import androidx.activity.ComponentActivity
import androidx.core.app.PictureInPictureModeChangedInfo
import androidx.core.util.Consumer
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import java.lang.ref.WeakReference

/**
 * The small window over the other apps. It is the app itself, made smaller, and
 * JavaScript draws the cat in it. Use it on the main thread.
 */
class CallWindow(private val onChange: (isOpen: Boolean) -> Unit) {
  /** Null while the app must not become a window. */
  private var isPaused: Boolean? = null
  private var owner = WeakReference<ComponentActivity>(null)

  private val onModeChanged = Consumer<PictureInPictureModeChangedInfo> { info ->
    onChange(info.isInPictureInPictureMode)
    if (info.isInPictureInPictureMode) owner.get()?.let(::keepDrawing)
  }

  /**
   * To Android an app in a window is paused, and then React Native stops drawing.
   * Out of sight, or with the screen off, it has to stop again.
   */
  private val onLifecycle = LifecycleEventObserver { _, event ->
    val activity = owner.get() ?: return@LifecycleEventObserver
    when (event) {
      Lifecycle.Event.ON_START, Lifecycle.Event.ON_PAUSE -> keepDrawing(activity)
      Lifecycle.Event.ON_STOP -> hostOf(activity)?.onHostPause(activity)
      else -> Unit
    }
  }

  fun show(activity: ComponentActivity, isPaused: Boolean) {
    if (!isSupported(activity)) return
    if (owner.get() !== activity) {
      owner.get()?.let(::forget)
      owner = WeakReference(activity)
      activity.addOnPictureInPictureModeChangedListener(onModeChanged)
      activity.lifecycle.addObserver(onLifecycle)
    }
    this.isPaused = isPaused
    activity.setPictureInPictureParams(params(activity, isPaused))
  }

  fun hide(activity: ComponentActivity) {
    isPaused = null
    if (!isSupported(activity)) return
    activity.setPictureInPictureParams(params(activity, null))
    // Otherwise the whole app would stay there, too small to use
    if (activity.isInPictureInPictureMode) activity.moveTaskToBack(true)
  }

  /** From Android 12 on, the system opens the window by itself. */
  fun onLeaving() {
    val activity = owner.get() ?: return
    val isPaused = isPaused ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return
    // The person may have turned the windows off for this app
    runCatching { activity.enterPictureInPictureMode(params(activity, isPaused)) }
  }

  private fun forget(activity: ComponentActivity) {
    activity.removeOnPictureInPictureModeChangedListener(onModeChanged)
    activity.lifecycle.removeObserver(onLifecycle)
  }

  /** Posted, to come after React Native handles the same change. */
  private fun keepDrawing(activity: ComponentActivity) {
    activity.window.decorView.post {
      val isVisible = activity.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
      if (isVisible && activity.isInPictureInPictureMode) hostOf(activity)?.onHostResume(activity)
    }
  }

  private fun hostOf(activity: Activity): ReactHost? =
    (activity.application as? ReactApplication)?.reactHost

  private fun isSupported(activity: Activity) =
    activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

  private fun params(activity: Activity, isPaused: Boolean?): PictureInPictureParams {
    val builder = PictureInPictureParams.Builder().setAspectRatio(SHAPE)
    if (isPaused != null) builder.setActions(actions(activity, isPaused))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setAutoEnterEnabled(isPaused != null).setSeamlessResizeEnabled(false)
    }
    return builder.build()
  }

  private fun actions(activity: Activity, isPaused: Boolean): List<RemoteAction> {
    fun action(name: String, icon: Int, label: Int): RemoteAction {
      val text = activity.getString(label)
      val intent = VoiceCallService.actionIntent(activity, name)
      return RemoteAction(Icon.createWithResource(activity, icon), text, text, intent)
    }
    return listOf(
      if (isPaused) {
        action("resume", R.drawable.voice_call_ic_resume, R.string.voice_call_resume)
      } else {
        action("pause", R.drawable.voice_call_ic_pause, R.string.voice_call_pause)
      },
      action("end", R.drawable.voice_call_ic_end, R.string.voice_call_end),
    )
  }

  private companion object {
    val SHAPE = Rational(3, 4)
  }
}
