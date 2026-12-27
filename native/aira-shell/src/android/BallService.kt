package com.aira.shell

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.BitmapDrawable
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import android.text.SpannableString
import android.text.style.ForegroundColorSpan
import android.text.style.RelativeSizeSpan
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs

class BallService : Service() {

    companion object {
        @Volatile var instance: BallService? = null
        // App (WebView) yahan sunti hai taaki Gemma se jawab le
        @Volatile var onHeard: ((String) -> Unit)? = null
    }

    private var recognizer: SpeechRecognizer? = null
    private var card: TextView? = null
    private var thinking = false
    private var single: Runnable? = null
    private var voice: TextToSpeech? = null
    private var voiceReady = false
    private var askAfterSpeech = false

    private fun stopVoice() {
        voice?.stop()
        Voice.stop()
    }

    private fun sheetStyle() = getSharedPreferences("aira_ball", Context.MODE_PRIVATE).getBoolean("sheet", false)

    private fun setUpVoice() {
        voice = TextToSpeech(this) { status ->
            if (status != TextToSpeech.SUCCESS) return@TextToSpeech
            voice?.language = Locale("en", "IN")
            voice?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) { handler.post { listenForReply() } }
                @Deprecated("Deprecated in Java")
                override fun onError(id: String?) { handler.post { listenForReply() } }
            })
            voiceReady = true
        }
    }

    // Jawab bolo; agar haan/na chahiye to bolne ke BAAD sunna shuru karo
    private fun speak(text: String, ask: Boolean) {
        askAfterSpeech = ask
        val clean = text.replace(Regex("[*#`_]"), "").take(500)
        if (Voice.ready(this)) Voice.speak(this, clean) { listenForReply() }
        else if (voiceReady) voice?.speak(clean, TextToSpeech.QUEUE_FLUSH, null, "aira")
        else listenForReply()
    }

    private fun listenForReply() {
        if (!askAfterSpeech || panel == null) return
        askAfterSpeech = false
        listen(keep = card?.text?.toString()?.removePrefix("●  "))
    }

    private fun singleTap() {
        stopVoice()
        if (thinking) {
            // Chalte kaam ko rokne ke liye
            thinking = false
            onHeard?.invoke("__stop__")
            show("Rok rahi hoon…", 2000)
        } else if (panel == null) {
            listen()
        } else {
            stopListening()
            hidePanel()
        }
    }

    private fun switchMenu() {
        val api = AiraApi(this)
        val now = api.active()
        menu(listOf(
            (if (now == "gemma") "✓ " else "") + "Gemma (phone)" to {
                api.use("gemma")
                show("Ab Gemma jawab degi.", 2000)
            },
            (if (now != "gemma") "✓ " else "") + "API" to {
                val saved = api.saved()
                if (saved.isEmpty()) show("Koi API key aur model save nahi. Chat mein 'api' likho.", 4000)
                else menu(saved.map { name ->
                    (if (now == name) "✓ " else "") + name to {
                        api.use(name)
                        show("Ab sirf $name jawab dega.", 2000)
                    }
                })
            }
        ))
    }

    private fun menu(items: List<Pair<String, () -> Unit>>) {
        hidePanel()
        val width = dp(180)
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        for ((title, action) in items) {
            list.addView(TextView(this).apply {
                text = title
                textSize = 14f
                setTextColor(Color.parseColor("#14161A"))
                setPadding(dp(16), dp(12), dp(16), dp(12))
                background = GradientDrawable().apply {
                    cornerRadius = dp(16).toFloat()
                    setColor(Color.WHITE)
                    setStroke(dp(1), Color.parseColor("#E2E4EA"))
                }
                setOnClickListener {
                    hidePanel()
                    action()
                }
            }, LinearLayout.LayoutParams(width, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(6) })
        }
        val onLeft = lastX < resources.displayMetrics.widthPixels / 2
        val place = params(width, WindowManager.LayoutParams.WRAP_CONTENT).apply {
            x = if (onLeft) lastX + dp(50) else lastX - width - dp(6)
            y = lastY
        }
        windows.addView(list, place)
        panel = list
        handler.postDelayed(hide, 6000)
    }
    private var photo: Bitmap? = null

    // Camera wali photo card par dikhane ke liye
    fun showPhoto(full: Bitmap) {
        val max = dp(200).toFloat()
        val scale = minOf(max / full.width, max / full.height)
        val small = Bitmap.createScaledBitmap(full, (full.width * scale).toInt(), (full.height * scale).toInt(), true)
        handler.post { photo = small }
    }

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
        instance = this
        setUpVoice()
    }

    override fun onDestroy() {
        instance = null
        voice?.shutdown()
        stopListening()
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
            var type = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            if (checkSelfPermission(android.Manifest.permission.CAMERA) ==
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
            }
            startForeground(7, note, type)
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
            textSize = 16f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = GradientDrawable(GradientDrawable.Orientation.TL_BR,
                intArrayOf(Color.parseColor("#5A72FF"), Color.parseColor("#14161A"))).apply {
                shape = GradientDrawable.OVAL
                setStroke(dp(1), Color.parseColor("#66FFFFFF"))
            }
            alpha = 0.92f
        }
        val place = params(dp(44), dp(44)).apply { x = dp(8); y = dp(180) }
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
                    lastX = place.x
                    lastY = place.y
                    val waiting = single
                    if (waiting != null) {
                        // Double tap: model switch menu
                        handler.removeCallbacks(waiting)
                        single = null
                        stopListening()
                        switchMenu()
                    } else {
                        val run = Runnable {
                            single = null
                            singleTap()
                        }
                        single = run
                        handler.postDelayed(run, 300)
                    }
                }
            }
            true
        }
        windows.addView(view, place)
        ball = view
    }

    private var lastX = 0
    private var lastY = 0

    private fun listen(retry: Boolean = true, keep: String? = null) {
        stopVoice()
        val above = if (keep == null) "" else "$keep\n\n"
        if (thinking) {
            show("Soch rahi hoon…")
            return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            show("Phone mein speech service nahi mili.", 4000)
            return
        }
        stopListening()
        if (keep == null) photo = null
        show("$above🎙 …")
        recognizer = SpeechRecognizer.createSpeechRecognizer(this).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onResults(results: Bundle) {
                    val said = first(results)
                    stopListening()
                    if (said.isNotEmpty()) heard(said)
                    else if (keep != null) show(keep)
                    else show("Kuch sunai nahi diya.", 3000)
                }
                override fun onPartialResults(partial: Bundle) {
                    val said = first(partial)
                    if (said.isNotEmpty()) show("$above🎙 $said")
                }
                override fun onError(error: Int) {
                    stopListening()
                    // 5 = client error, 8 = busy: ek baar khud dobara koshish
                    if (retry && (error == 5 || error == 8)) {
                        handler.postDelayed({ if (panel != null && recognizer == null) listen(false, keep) }, 500)
                        return
                    }
                    // Plan dikh raha ho to use hatao mat; ball dabakar dobara bol sakte hain
                    if (keep != null) show(keep)
                    else show("Sun nahi paayi (error $error). Ball dobara dabao.", 4000)
                }
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
            startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN")
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true))
        }
    }

    private fun first(bundle: Bundle) =
        bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""

    private fun heard(said: String) {
        val send = onHeard
        if (send == null) {
            show("AIRA app band hai. Use ek baar kholo.", 4000)
            return
        }
        thinking = true
        show("$said\n\n…")
        send(said)
    }

    // Screenshot se pehle card hatao, taaki woh tasveer mein na aaye
    fun clearPanel() {
        handler.post { hidePanel() }
    }

    // App se jawab (tukdon mein badhta hua poora text)
    fun answer(text: String, done: Boolean, ask: Boolean = false) {
        handler.post {
            if (done) thinking = false
            if (panel != null || done) show(text)
            if (done) speak(text, ask)
        }
    }

    private fun stopListening() {
        askAfterSpeech = false
        recognizer?.destroy()
        recognizer = null
    }

    private fun show(message: String, hideAfter: Long = 0) {
        handler.removeCallbacks(hide)
        val text = SpannableString("●  $message").apply {
            setSpan(ForegroundColorSpan(Color.parseColor("#2F4BFF")), 0, 1, 0)
            setSpan(RelativeSizeSpan(0.7f), 0, 1, 0)
        }
        if (panel == null) addPanel()
        card?.text = text
        card?.setCompoundDrawablesWithIntrinsicBounds(null, photo?.let { BitmapDrawable(resources, it) }, null, null)
        if (hideAfter > 0) handler.postDelayed(hide, hideAfter)
    }

    private fun addPanel() {
        val sheet = sheetStyle()
        val width = if (sheet) resources.displayMetrics.widthPixels else dp(230)
        val onLeft = lastX < resources.displayMetrics.widthPixels / 2
        val view = TextView(this).apply {
            textSize = if (sheet) 17f else 14f
            maxLines = 14
            setTextColor(Color.parseColor("#14161A"))
            val pad = if (sheet) dp(22) else dp(14)
            setPadding(pad, if (sheet) dp(20) else dp(10), pad, if (sheet) dp(34) else dp(10))
            background = GradientDrawable().apply {
                val r = dp(if (sheet) 26 else 18).toFloat()
                if (sheet) cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) else cornerRadius = r
                setColor(Color.WHITE)
                setStroke(dp(1), Color.parseColor("#E2E4EA"))
            }
            setOnClickListener {
                stopVoice()
                stopListening()
                hidePanel()
            }
        }
        val holder = FrameLayout(this).apply {
            addView(view, FrameLayout.LayoutParams(width, FrameLayout.LayoutParams.WRAP_CONTENT))
        }
        val place = params(width, WindowManager.LayoutParams.WRAP_CONTENT).apply {
            x = if (sheet) 0 else if (onLeft) lastX + dp(50) else lastX - width - dp(6)
            y = if (sheet) 0 else lastY
        }
        if (sheet) {
            place.gravity = Gravity.BOTTOM or Gravity.START
            view.translationY = dp(300).toFloat()
        } else {
            view.translationX = (if (onLeft) -width else width).toFloat()
        }
        windows.addView(holder, place)
        view.animate().translationX(0f).translationY(0f).setDuration(260).start()
        card = view
        panel = holder
    }

    private fun hidePanel() {
        handler.removeCallbacks(hide)
        panel?.let { windows.removeView(it) }
        panel = null
        card = null
    }
}
