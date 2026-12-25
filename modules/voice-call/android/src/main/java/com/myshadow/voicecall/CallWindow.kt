package com.myshadow.voicecall

import android.animation.ObjectAnimator
import android.animation.PropertyValuesHolder
import android.animation.ValueAnimator
import android.app.Activity
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Icon
import android.os.Build
import android.util.Rational
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.core.app.PictureInPictureModeChangedInfo
import androidx.core.util.Consumer
import java.lang.ref.WeakReference

/**
 * The small window with the cat, over the other apps. It is drawn here because
 * React Native stops drawing when the app leaves the screen. Use it on the main
 * thread.
 */
class CallWindow {
  /** `picture` is the name of a drawable of the app. */
  data class Content(val picture: String, val label: String, val isPaused: Boolean)

  /** Null while the app must not become a window. */
  private var content: Content? = null
  private var owner = WeakReference<ComponentActivity>(null)
  private var view: WindowView? = null

  private val onModeChanged = Consumer<PictureInPictureModeChangedInfo> { info ->
    val activity = owner.get() ?: return@Consumer
    if (info.isInPictureInPictureMode) cover(activity) else uncover()
  }

  fun show(activity: ComponentActivity, next: Content) {
    if (!isSupported(activity)) return
    if (owner.get() !== activity) {
      uncover()
      owner.get()?.removeOnPictureInPictureModeChangedListener(onModeChanged)
      owner = WeakReference(activity)
      activity.addOnPictureInPictureModeChangedListener(onModeChanged)
    }
    content = next
    activity.setPictureInPictureParams(params(activity, next))
    view?.show(next)
  }

  fun hide(activity: ComponentActivity) {
    content = null
    if (!isSupported(activity)) return
    activity.setPictureInPictureParams(params(activity, null))
    // Otherwise the whole app would stay there, too small to use
    if (activity.isInPictureInPictureMode) activity.moveTaskToBack(true)
  }

  /** From Android 12 on, the system opens the window by itself. */
  fun onLeaving() {
    val activity = owner.get() ?: return
    val shown = content ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return
    // The person may have turned the windows off for this app
    runCatching { activity.enterPictureInPictureMode(params(activity, shown)) }
  }

  private fun isSupported(activity: Activity) =
    activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

  private fun params(activity: Activity, shown: Content?): PictureInPictureParams {
    val builder = PictureInPictureParams.Builder().setAspectRatio(SHAPE)
    if (shown != null) builder.setActions(actions(activity, shown.isPaused))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setAutoEnterEnabled(shown != null).setSeamlessResizeEnabled(false)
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

  private fun cover(activity: Activity) {
    val shown = content ?: return
    if (view != null) return
    view = WindowView(activity).also {
      it.show(shown)
      (activity.window.decorView as ViewGroup).addView(it)
    }
  }

  private fun uncover() {
    view?.let { (it.parent as? ViewGroup)?.removeView(it) }
    view = null
  }

  private class WindowView(activity: Activity) : FrameLayout(activity) {
    private val cat = ImageView(activity)
    private val label = TextView(activity)
    private var picture = ""
    private var breath: ValueAnimator? = null

    init {
      val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
      val isDark = night == Configuration.UI_MODE_NIGHT_YES
      setBackgroundColor(Color.parseColor(if (isDark) "#2C2752" else "#B9B4F0"))
      cat.scaleType = ImageView.ScaleType.CENTER_CROP
      addView(cat, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))

      val padding = (6 * resources.displayMetrics.density).toInt()
      label.setPadding(padding, padding, padding, padding)
      label.setBackgroundColor(Color.argb(178, 0, 0, 0))
      label.setTextColor(Color.WHITE)
      label.textSize = 12f
      label.maxLines = 1
      label.gravity = Gravity.CENTER
      label.typeface = Typeface.DEFAULT_BOLD
      addView(
        label,
        LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM),
      )
    }

    fun show(content: Content) {
      label.text = content.label
      if (content.picture == picture) return
      picture = content.picture
      cat.setImageBitmap(load(picture))
    }

    private fun load(name: String): Bitmap? {
      val id = resources.getIdentifier(name, "drawable", context.packageName)
      if (id == 0) return null
      // The picture is big enough without the scale of the screen
      return BitmapFactory.decodeResource(
        resources,
        id,
        BitmapFactory.Options().apply { inScaled = false },
      )
    }

    /** Only a slow breath: the 3D cat would take the processor from the voice. */
    override fun onAttachedToWindow() {
      super.onAttachedToWindow()
      breath = ObjectAnimator.ofPropertyValuesHolder(
        cat,
        PropertyValuesHolder.ofFloat(View.SCALE_X, 1f, 1.03f),
        PropertyValuesHolder.ofFloat(View.SCALE_Y, 1f, 1.03f),
      ).apply {
        duration = BREATH_MS
        repeatCount = ValueAnimator.INFINITE
        repeatMode = ValueAnimator.REVERSE
        start()
      }
    }

    override fun onDetachedFromWindow() {
      breath?.cancel()
      super.onDetachedFromWindow()
    }
  }

  private companion object {
    val SHAPE = Rational(3, 4)
    const val BREATH_MS = 1_800L
  }
}
