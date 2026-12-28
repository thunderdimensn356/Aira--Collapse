package com.aira.shell

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Rect
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

// Function link: kisi app ke message box ko "seekhna" aur baad mein use karna
class Links(private val service: ControlService) {

    private val windows = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val handler = Handler(Looper.getMainLooper())
    private var overlay: View? = null
    private val chatApps = Regex("whatsapp|telegram|messag|instagram|android\\.gm")

    private fun close() {
        overlay?.let { windows.removeView(it) }
        overlay = null
    }

    private fun button(title: String, onTap: () -> Unit) = TextView(service).apply {
        text = title
        textSize = 15f
        setTextColor(Color.WHITE)
        setBackgroundColor(Color.parseColor("#14161A"))
        setPadding(40, 30, 40, 30)
        setOnClickListener { onTap() }
    }

    private fun show(view: View, full: Boolean) {
        close()
        val size = if (full) WindowManager.LayoutParams.MATCH_PARENT else WindowManager.LayoutParams.WRAP_CONTENT
        val place = WindowManager.LayoutParams(size, size, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT)
        place.gravity = if (full) Gravity.TOP else Gravity.BOTTOM
        if (!full) place.y = 200
        windows.addView(view, place)
        overlay = view
    }

    fun pick() = show(button("◎  Message box chuno") {
        val cover = View(service)
        cover.setBackgroundColor(Color.parseColor("#22000000"))
        cover.setOnTouchListener { _, event ->
            if (event.action == android.view.MotionEvent.ACTION_UP) {
                val x = event.rawX.toInt()
                val y = event.rawY.toInt()
                close()
                handler.postDelayed({ picked(x, y) }, 300)
            }
            true
        }
        show(cover, true)
    }, false)

    private fun nodes(): List<AccessibilityNodeInfo> {
        val found = mutableListOf<AccessibilityNodeInfo>()
        fun walk(node: AccessibilityNodeInfo?) {
            if (node == null || found.size > 800) return
            if (node.isVisibleToUser) found.add(node)
            for (i in 0 until node.childCount) walk(node.getChild(i))
        }
        walk(service.rootInActiveWindow)
        return found
    }

    private fun picked(x: Int, y: Int) {
        val box = Rect()
        val hit = nodes().filter { it.getBoundsInScreen(box); box.contains(x, y) && it.isEditable }.firstOrNull()
        val pkg = service.rootInActiveWindow?.packageName?.toString()
        if (hit == null || pkg == null || hit.isPassword) {
            Toast.makeText(service, "Yahan message box nahi mila. Box par hi tap karo.", Toast.LENGTH_LONG).show()
            return pick()
        }
        val menu = LinearLayout(service).apply { orientation = LinearLayout.VERTICAL }
        for ((title, mode) in listOf("Copy foreground link" to "fg", "Copy background link" to "bg")) {
            menu.addView(button(title) {
                val link = Uri.Builder().scheme("aira").authority("fn").appendQueryParameter("app", pkg)
                    .appendQueryParameter("box", hit.viewIdResourceName ?: "").appendQueryParameter("mode", mode)
                    .build().toString()
                val clipboard = service.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                clipboard.setPrimaryClip(ClipData.newPlainText("AIRA link", link))
                Toast.makeText(service, "Link copy ho gaya", Toast.LENGTH_SHORT).show()
                close()
            })
        }
        menu.addView(button("Band karo") { close() })
        show(menu, false)
    }

    private fun texts() = nodes().filter { !it.isEditable && !it.isPassword }
        .mapNotNull { it.text?.toString()?.trim() }.filter { it.isNotEmpty() }

    // App kholo, box mein likho, bhejo; bg ho to jawab padh kar wapas AIRA par aao
    fun ask(pkg: String, boxId: String, question: String, background: Boolean,
            ok: (String) -> Unit, fail: (String) -> Unit) {
        // Gemini ka box Google app ke naam se dikhta hai, par kholna Gemini app ko hai
        val gemini = if (pkg == "com.google.android.googlequicksearchbox")
            service.packageManager.getLaunchIntentForPackage("com.google.android.apps.bard") else null
        val launch = gemini ?: service.packageManager.getLaunchIntentForPackage(pkg) ?: return fail("App nahi khuli.")
        service.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        if (question.isEmpty()) return ok("Khol diya.")

        fun back() {
            service.packageManager.getLaunchIntentForPackage(service.packageName)?.let {
                service.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }

        fun waitAnswer(before: Set<String>, last: String, same: Int, seconds: Int) {
            // Sirf usi app ki screen padho, AIRA ya kisi aur ki nahi
            if (service.rootInActiveWindow?.packageName?.toString() != pkg) {
                if (seconds >= 60) return fail("App se hat gaye, jawab nahi padh paayi.")
                handler.postDelayed({ waitAnswer(before, last, 0, seconds + 1) }, 1000)
                return
            }
            val fresh = texts().filter { it !in before && it != question }.joinToString("\n")
            val count = if (fresh.isNotEmpty() && fresh == last) same + 1 else 0
            if (count >= 4 || seconds >= 60) {
                back()
                if (fresh.isEmpty()) fail("Jawab padh nahi paayi.") else ok(fresh.take(4000))
                return
            }
            handler.postDelayed({ waitAnswer(before, fresh, count, seconds + 1) }, 1000)
        }

        fun write(tries: Int) {
            val field = nodes().firstOrNull { boxId.isNotEmpty() && it.viewIdResourceName == boxId }
                ?: nodes().firstOrNull { it.isEditable && !it.isPassword }
            if (field == null || service.rootInActiveWindow?.packageName?.toString() != pkg) {
                if (tries >= 15) return fail("Message box nahi mila.")
                handler.postDelayed({ write(tries + 1) }, 1000)
                return
            }
            val before = texts().toSet()
            field.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
            val data = Bundle()
            data.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, question)
            if (!field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, data)) return fail("Likh nahi paayi.")
            // Chat apps mein sirf likhte hain, bhejte nahi
            if (chatApps.containsMatchIn(pkg)) return ok("Likh diya hai. Bhejna tum khud.")
            handler.postDelayed({
                val send = nodes().firstOrNull {
                    Regex("send|submit", RegexOption.IGNORE_CASE).containsMatchIn(
                        (it.contentDescription ?: it.text ?: "").toString())
                }
                var target = send
                while (target != null && !target.isClickable) target = target.parent
                if (target?.performAction(AccessibilityNodeInfo.ACTION_CLICK) != true) {
                    fail("Likh diya, par Send button nahi mila.")
                } else if (background) {
                    handler.postDelayed({ waitAnswer(before, "", 0, 0) }, 2000)
                } else ok("Bhej diya.")
            }, 800)
        }

        handler.postDelayed({ write(0) }, 2000)
    }
}
