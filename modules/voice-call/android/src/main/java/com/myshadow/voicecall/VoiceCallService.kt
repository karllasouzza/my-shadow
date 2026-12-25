package com.myshadow.voicecall

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Keeps the voice conversation going with the app out of sight or the screen off.
 * The conversation itself is in JavaScript, whose timers stop in the background
 * unless a task like this one is running.
 */
class VoiceCallService : HeadlessJsTaskService() {
  private var title = ""
  private var startedAt = 0L

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val action = intent?.getStringExtra(EXTRA_ACTION)
    if (action != null) {
      onAction?.invoke(action)
      if (current == null) stopSelf()
      return START_NOT_STICKY
    }
    title = intent?.getStringExtra(EXTRA_TITLE).orEmpty()
    startedAt = System.currentTimeMillis()
    current = this
    showFirst()
    super.onStartCommand(intent, flags, startId)
    // The conversation would not be there anymore
    return START_NOT_STICKY
  }

  override fun getTaskConfig(intent: Intent?) =
    HeadlessJsTaskConfig(TASK, Arguments.createMap(), 0, true)

  /** The person took the app out of the recent ones. */
  override fun onTaskRemoved(rootIntent: Intent?) {
    onAction?.invoke("end")
    stopSelf()
  }

  override fun onDestroy() {
    if (current === this) current = null
    super.onDestroy()
  }

  private fun showFirst() {
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    } else {
      0
    }
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(isPaused = false), type)
  }

  private fun update(isPaused: Boolean) {
    notifications.notify(NOTIFICATION_ID, notification(isPaused))
  }

  private val notifications get() = getSystemService(NotificationManager::class.java)

  private fun notification(isPaused: Boolean): Notification {
    notifications.createNotificationChannel(
      NotificationChannel(CHANNEL, getString(R.string.voice_call_channel), NotificationManager.IMPORTANCE_LOW),
    )
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 0, it, FLAGS)
    }
    val toggle = if (isPaused) "resume" else "pause"
    val toggleLabel = if (isPaused) R.string.voice_call_resume else R.string.voice_call_pause
    // Nothing of what is said goes here: it can be read with the phone locked
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.voice_call_ic_mic)
      .setContentTitle(title)
      .setContentText(getString(if (isPaused) R.string.voice_call_paused else R.string.voice_call_open))
      .setContentIntent(open)
      .setWhen(startedAt)
      .setUsesChronometer(true)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .addAction(0, getString(toggleLabel), actionIntent(this, toggle))
      .addAction(0, getString(R.string.voice_call_end), actionIntent(this, "end"))
      .build()
  }

  companion object {
    private const val TASK = "VoiceCall"
    private const val CHANNEL = "voice_call"
    private const val NOTIFICATION_ID = 7301
    private const val EXTRA_TITLE = "title"
    private const val EXTRA_ACTION = "action"
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    @Volatile private var current: VoiceCallService? = null

    /** Receives "pause", "resume" and "end". */
    @Volatile var onAction: ((String) -> Unit)? = null

    fun startIntent(context: Context, title: String): Intent =
      Intent(context, VoiceCallService::class.java).putExtra(EXTRA_TITLE, title)

    /** For the buttons outside the app. */
    fun actionIntent(context: Context, action: String): PendingIntent {
      val intent = Intent(context, VoiceCallService::class.java).putExtra(EXTRA_ACTION, action)
      return PendingIntent.getService(context, action.hashCode(), intent, FLAGS)
    }

    fun setPaused(isPaused: Boolean) {
      current?.update(isPaused)
    }
  }
}
