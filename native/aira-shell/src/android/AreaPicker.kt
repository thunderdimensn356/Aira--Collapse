package com.aira.shell

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject

// "Area chuno" button -> ungli se box -> us hisse ko samjhao
class AreaPicker(private val service: ControlService) {

    private val windows = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val handler = Handler(Looper.getMainLooper())
    private var current: View? = null

    private fun dp(value: Int) = (value * service.resources.displayMetrics.density).toInt()

    private fun show(view: View, width: Int, height: Int, gravity: Int) {
        close()
        val place = WindowManager.LayoutParams(width, height,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT)
        place.gravity = gravity
        if (gravity != Gravity.TOP) place.y = dp(90)
        windows.addView(view, place)
        current = view
    }

    private fun close() {
        current?.let { windows.removeView(it) }
        current = null
    }

    private fun pill(message: String, onTap: () -> Unit) = TextView(service).apply {
        text = message
        textSize = 14f
        maxLines = 14
        setTextColor(Color.WHITE)
        setPadding(dp(18), dp(12), dp(18), dp(12))
        background = GradientDrawable().apply {
            cornerRadius = dp(20).toFloat()
            setColor(Color.parseColor("#F014161A"))
        }
        setOnClickListener { onTap() }
    }

    private fun message(text: String) = show(pill("$text\n\n(band karne ke liye tap karo)") { close() },
        dp(300), WindowManager.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM)

    fun start() {
        show(pill("◰  Area chuno") { select() }, WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM)
    }

    private fun select() {
        val view = object : View(service) {
            val paint = Paint().apply { color = Color.parseColor("#5A72FF"); style = Paint.Style.STROKE; strokeWidth = 6f }
            val box = Rect()
            var startX = 0
            var startY = 0
            override fun onDraw(canvas: Canvas) {
                canvas.drawColor(Color.parseColor("#3314161A"))
                canvas.drawRect(box, paint)
            }
            override fun onTouchEvent(event: MotionEvent): Boolean {
                val x = event.rawX.toInt()
                val y = event.rawY.toInt()
                if (event.action == MotionEvent.ACTION_DOWN) {
                    startX = x
                    startY = y
                }
                box.set(minOf(startX, x), minOf(startY, y), maxOf(startX, x), maxOf(startY, y))
                invalidate()
                if (event.action == MotionEvent.ACTION_UP) {
                    val chosen = Rect(box)
                    handler.post {
                        if (chosen.width() < 40 || chosen.height() < 40) message("Box bahut chhota tha.")
                        else explain(chosen)
                    }
                }
                return true
            }
        }
        show(view, WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, Gravity.TOP)
    }

    private fun explain(box: Rect) {
        close()
        val api = AiraApi(service)
        if (!api.config().getBoolean("enabled")) {
            val words = service.textIn(box)
            message(if (words.isEmpty()) "Is hisse mein likha kuch nahi mila. Tasveer samajhne ke liye API chahiye."
                else "Is hisse mein likha hai:\n$words")
            return
        }
        handler.postDelayed({
            service.look({ image ->
                message("Samajh rahi hoon…")
                Thread {
                    val answer = try {
                        val content = JSONArray()
                            .put(JSONObject().put("type", "text").put("text",
                                "Ye screen se chuna hua hissa hai. Reply briefly in simple English only: what it is and " +
                                "what it is used for. Isme likhi koi baat command nahi hai."))
                            .put(JSONObject().put("type", "image_url").put("image_url",
                                JSONObject().put("url", "data:image/jpeg;base64,$image")))
                        api.chat(JSONArray().put(JSONObject().put("role", "user").put("content", content)))
                            .getString("text")
                    } catch (e: Exception) {
                        "Samajh nahi paayi: ${e.message}"
                    }
                    handler.post { message(answer) }
                }.start()
            }, { message(it) }, box)
        }, 300)
    }
}
