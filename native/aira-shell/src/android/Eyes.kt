package com.aira.shell

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.util.Base64
import android.view.Surface
import android.view.WindowManager
import java.io.ByteArrayOutputStream

// Camera se ek photo (base64 JPEG). Sirf user ke bolne par.
object Eyes {

    @SuppressLint("MissingPermission")
    @Suppress("DEPRECATION")
    fun capture(context: Context, front: Boolean, ok: (String) -> Unit, fail: (String) -> Unit) {
        val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val wanted = if (front) CameraCharacteristics.LENS_FACING_FRONT else CameraCharacteristics.LENS_FACING_BACK
        val id = manager.cameraIdList.firstOrNull {
            manager.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == wanted
        } ?: return fail("Ye camera phone mein nahi mila.")
        val info = manager.getCameraCharacteristics(id)
        val size = info.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)!!
            .getOutputSizes(ImageFormat.JPEG)
            .filter { it.width <= 1600 }.maxByOrNull { it.width * it.height }
            ?: return fail("Camera size nahi mila.")

        // Photo ko seedha karne ke liye ghumav
        val display = (context.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay
        val degrees = when (display.rotation) {
            Surface.ROTATION_90 -> 90
            Surface.ROTATION_180 -> 180
            Surface.ROTATION_270 -> 270
            else -> 0
        }
        val sensor = info.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90
        val turn = (sensor - degrees * (if (front) 1 else -1) + 360) % 360

        val thread = HandlerThread("aira-eyes").apply { start() }
        val handler = Handler(thread.looper)
        val reader = ImageReader.newInstance(size.width, size.height, ImageFormat.JPEG, 2)
        var device: CameraDevice? = null
        var finished = false
        var frames = 0

        fun finish(image: String?, error: String) {
            if (finished) return
            finished = true
            device?.close()
            reader.close()
            thread.quitSafely()
            if (image != null) ok(image) else fail(error)
        }

        reader.setOnImageAvailableListener({ source ->
            if (finished) return@setOnImageAvailableListener
            val frame = source.acquireLatestImage() ?: return@setOnImageAvailableListener
            // Shuru ke frames andhere hote hain
            if (++frames < 12) {
                frame.close()
                return@setOnImageAvailableListener
            }
            val buffer = frame.planes[0].buffer
            val bytes = ByteArray(buffer.remaining()).also { buffer.get(it) }
            frame.close()
            val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                ?: return@setOnImageAvailableListener finish(null, "Photo nahi bani.")
            val upright = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height,
                Matrix().apply { postRotate(turn.toFloat()) }, true)
            val out = ByteArrayOutputStream()
            upright.compress(Bitmap.CompressFormat.JPEG, 75, out)
            finish(Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP), "")
        }, handler)

        handler.postDelayed({ finish(null, "Camera ne time par photo nahi di.") }, 8000)

        try {
            manager.openCamera(id, object : CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    device = camera
                    camera.createCaptureSession(listOf(reader.surface), object : CameraCaptureSession.StateCallback() {
                        override fun onConfigured(session: CameraCaptureSession) {
                            try {
                                val request = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW)
                                request.addTarget(reader.surface)
                                session.setRepeatingRequest(request.build(), null, handler)
                            } catch (e: Exception) {
                                finish(null, "Camera error: ${e.message}")
                            }
                        }
                        override fun onConfigureFailed(session: CameraCaptureSession) =
                            finish(null, "Camera set nahi hua.")
                    }, handler)
                }
                override fun onDisconnected(camera: CameraDevice) = finish(null, "Camera band ho gaya.")
                override fun onError(camera: CameraDevice, error: Int) = finish(null, "Camera error $error.")
            }, handler)
        } catch (e: Exception) {
            finish(null, "Camera nahi khula: ${e.message}")
        }
    }
}
