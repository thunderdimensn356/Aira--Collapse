package com.aira.shell

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.TextView
import kotlin.math.abs

class BallService : Service() {

    private lateinit var windows: WindowManager
    private var ball: View? = null
    private var panel: View? = null
    private val handler = Handler(Looper.getMainLooper())
    private val hide = Runnable { hidePanel() }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_NOT_STICKY

    override fun onCreate() {
        super.onCreate()
        startAsForeground()
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return
        }
        windows = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        showBall()
    }

    override fun onDestroy() {
        hidePanel()
        ball?.let { windows.removeView(it) }
        ball = null
        super.onDestroy()
    }

    // Foreground service: app band hone par bhi ball rahe
    private fun startAsForeground() {
        val builder = if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel("aira_ball", "AIRA ball", NotificationManager.IMPORTANCE_LOW))
            Notification.Builder(this, "aira_ball")
        } else {
            @Suppress("DEPRECATION") Notification.Builder(this)
        }
        val note = builder.setSmallIcon(applicationInfo.icon)
            .setContentTitle("AIRA floating ball on hai")
            .build()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(7, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(7, note)
        }
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    private fun params(width: Int, height: Int): WindowManager.LayoutParams {
        @Suppress("DEPRECATION")
        val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else WindowManager.LayoutParams.TYPE_PHONE
        return WindowManager.LayoutParams(width, height, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT).apply {
            gravity = Gravity.TOP or Gravity.START
        }
    }

    private fun showBall() {
        val view = TextView(this).apply {
            text = "A"
            textSize = 22f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#14161A"))
                setStroke(dp(2), Color.parseColor("#2F4BFF"))
            }
        }
        val place = params(dp(56), dp(56)).apply { x = dp(8); y = dp(180) }
        var startX = 0
        var startY = 0
        var touchX = 0f
        var touchY = 0f
        var moved = false
        view.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    startX = place.x
                    startY = place.y
                    touchX = event.rawX
                    touchY = event.rawY
                    moved = false
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = event.rawX - touchX
                    val dy = event.rawY - touchY
                    if (abs(dx) > dp(8) || abs(dy) > dp(8)) {
                        moved = true
                        hidePanel()
                        place.x = startX + dx.toInt()
                        place.y = startY + dy.toInt()
                        windows.updateViewLayout(view, place)
                    }
                }
                MotionEvent.ACTION_UP -> if (!moved) {
                    if (panel == null) showPanel(place.x, place.y) else hidePanel()
                }
            }
            true
        }
        windows.addView(view, place)
        ball = view
    }

    private fun showPanel(ballX: Int, ballY: Int) {
        val width = dp(180)
        val onLeft = ballX < resources.displayMetrics.widthPixels / 2
        val card = TextView(this).apply {
            text = "Yes sir"
            textSize = 18f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                cornerRadius = dp(16).toFloat()
                setColor(Color.parseColor("#14161A"))
            }
        }
        // Card ball ki taraf se slide hokar aata hai
        val holder = FrameLayout(this).apply { addView(card, FrameLayout.LayoutParams(width, dp(56))) }
        val place = params(width, dp(56)).apply {
            x = if (onLeft) ballX + dp(64) else ballX - width - dp(8)
            y = ballY
        }
        card.translationX = (if (onLeft) -width else width).toFloat()
        windows.addView(holder, place)
        card.animate().translationX(0f).setDuration(220).start()
        panel = holder
        handler.postDelayed(hide, 3000)
    }

    private fun hidePanel() {
        handler.removeCallbacks(hide)
        panel?.let { windows.removeView(it) }
        panel = null
    }
}
