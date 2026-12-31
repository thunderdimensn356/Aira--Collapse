package com.aira.litertlm

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns

import org.apache.cordova.CallbackContext
import org.apache.cordova.CordovaPlugin
import org.apache.cordova.PluginResult

import org.json.JSONArray

import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Message
import com.google.ai.edge.litertlm.MessageCallback

import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class AiraLiteRTLMPlugin : CordovaPlugin() {

    companion object {
        private const val REQUEST_MODEL = 4101
        private const val PREFS = "aira_litertlm"
        private const val MODEL_KEY = "model_path"
    }

    private val executor = Executors.newSingleThreadExecutor()

    private var engine: Engine? = null
    @Volatile private var conversation: Conversation? = null

    private var selectedModelPath: String? = null
    private var selectingCallback: CallbackContext? = null
    @Volatile private var generating = false
    @Volatile private var cancelRequested = false

    override fun execute(
        action: String,
        args: JSONArray,
        callbackContext: CallbackContext
    ): Boolean {

        when (action) {

            "selectModel" -> {
                selectModel(callbackContext)
                return true
            }

            "initialize" -> {
                initializeModel(callbackContext)
                return true
            }

            "sendMessage" -> {
                val message = args.optString(0, "").trim()

                if (message.isEmpty()) {
                    callbackContext.error("Message cannot be empty.")
                } else {
                    sendMessage(message, callbackContext)
                }

                return true
            }

            "reset" -> {
                // Chat badalne par nayi conversation, model dobara load nahi hota
                executor.execute {
                    try {
                        val activeEngine = engine
                        if (activeEngine != null && !generating) {
                            conversation?.close()
                            conversation = createConversation(activeEngine)
                        }
                        callbackContext.success()
                    } catch (e: Exception) {
                        callbackContext.error(e.message ?: "Reset failed.")
                    }
                }
                return true
            }

            "cancelGeneration" -> {
                cancelGeneration(callbackContext)
                return true
            }

            "unload" -> {
                unloadModel(callbackContext)
                return true
            }
        }

        return false
    }

    private fun selectModel(callback: CallbackContext) {

        if (selectingCallback != null) {
            callback.error("Model picker is already open.")
            return
        }

        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
        }

        selectingCallback = callback

        try {
            cordova.startActivityForResult(
                this,
                intent,
                REQUEST_MODEL
            )
        } catch (e: Exception) {
            selectingCallback = null
            callback.error(e.message ?: "Could not open file picker.")
        }
    }

    override fun onActivityResult(
        requestCode: Int,
        resultCode: Int,
        intent: Intent?
    ) {
        super.onActivityResult(requestCode, resultCode, intent)

        if (requestCode != REQUEST_MODEL) return

        val callback = selectingCallback
        selectingCallback = null

        if (callback == null) return

        if (resultCode != Activity.RESULT_OK || intent?.data == null) {
            callback.error("Model selection cancelled.")
            return
        }

        val uri = intent.data!!

        executor.execute {
            try {
                val fileName = getFileName(uri)

                if (!fileName.endsWith(".litertlm", ignoreCase = true)) {
                    callback.error("Please select a .litertlm model file.")
                    return@execute
                }

                val modelFile = File(
                    cordova.context.filesDir,
                    "aira-model.litertlm"
                )

                cordova.context.contentResolver
                    .openInputStream(uri)
                    ?.use { input ->
                        modelFile.outputStream().use { output ->
                            input.copyTo(output)
                        }
                    } ?: throw Exception("Unable to read selected file.")

                if (!modelFile.exists() || modelFile.length() == 0L) {
                    modelFile.delete()
                    throw Exception("Imported model file is empty.")
                }

                selectedModelPath = modelFile.absolutePath

                cordova.context
                    .getSharedPreferences(PREFS, 0)
                    .edit()
                    .putString(MODEL_KEY, modelFile.absolutePath)
                    .apply()

                callback.success("Model imported successfully.")

            } catch (e: Exception) {
                callback.error(
                    e.message ?: "Model import failed."
                )
            }
        }
    }

    private fun getFileName(uri: Uri): String {

        var name = "model.litertlm"

        cordova.context.contentResolver.query(
            uri,
            arrayOf(OpenableColumns.DISPLAY_NAME),
            null,
            null,
            null
        )?.use { cursor ->

            if (cursor.moveToFirst()) {
                val index = cursor.getColumnIndex(
                    OpenableColumns.DISPLAY_NAME
                )

                if (index >= 0) {
                    name = cursor.getString(index) ?: name
                }
            }
        }

        return name
    }

    private fun initializeModel(callback: CallbackContext) {

        executor.execute {
            try {
                if (engine != null && conversation != null) {
                    callback.success("AIRA local AI is already initialized.")
                    return@execute
                }

                val path = selectedModelPath
                    ?: cordova.context
                        .getSharedPreferences(PREFS, 0)
                        .getString(MODEL_KEY, null)

                if (path.isNullOrBlank() || !File(path).exists()) {
                    throw Exception("Select a model before initialization.")
                }

                val newEngine = Engine(
                    EngineConfig(
                        modelPath = path,
                        backend = Backend.CPU(),
                        cacheDir = cordova.context.cacheDir.absolutePath
                    )
                )

                newEngine.initialize()

                val newConversation = createConversation(newEngine)

                engine = newEngine
                conversation = newConversation

                callback.success("AIRA local AI initialized successfully.")

            } catch (e: Exception) {
                conversation?.close()
                conversation = null

                engine?.close()
                engine = null

                callback.error(
                    e.message ?: "Model initialization failed."
                )
            }
        }
    }

    private fun createConversation(activeEngine: Engine): Conversation {
        return activeEngine.createConversation(
            ConversationConfig(
                systemInstruction = Contents.of(
                    "You are AIRA, a helpful AI assistant. " +
                    "Understand what the user means even with spelling mistakes. " +
                    "Give complete, accurate answers with as much detail as the question needs."
                )
            )
        )
    }

    private fun cancelGeneration(callback: CallbackContext) {
        val requestedConversation = conversation

        if (!generating || requestedConversation == null) {
            callback.success("No active generation.")
            return
        }

        cancelRequested = true

        executor.execute {
            try {
                if (
                    generating &&
                    cancelRequested &&
                    conversation === requestedConversation
                ) {
                    requestedConversation.cancelProcess()
                }

                callback.success("Generation cancellation requested.")
            } catch (e: Exception) {
                if (conversation === requestedConversation) {
                    cancelRequested = false
                }

                callback.error(
                    e.message ?: "Could not cancel generation."
                )
            }
        }
    }

    private fun sendMessage(
        text: String,
        callback: CallbackContext
    ) {
        executor.execute {
            val activeConversation = conversation
            val activeEngine = engine

            if (activeConversation == null || activeEngine == null) {
                callback.error("Initialize the model first.")
                return@execute
            }

            if (generating) {
                callback.error("AIRA is already generating a response.")
                return@execute
            }

            generating = true
            cancelRequested = false

            val terminal = AtomicBoolean(false)

            fun finishGeneration(error: Throwable? = null) {
                if (!terminal.compareAndSet(false, true)) return

                executor.execute {
                    if (cancelRequested) {
                        try {
                            activeConversation.close()

                            val freshConversation = createConversation(activeEngine)
                            conversation = freshConversation

                            generating = false
                            cancelRequested = false

                            callback.error("AIRA_GENERATION_CANCELLED")
                        } catch (e: Exception) {
                            generating = false
                            cancelRequested = false
                            callback.error(
                                "Cancellation reset failed: " +
                                (e.message ?: "Unknown error")
                            )
                        }
                    } else {
                        generating = false

                        if (error != null) {
                            callback.error(
                                error.message ?: "Generation failed."
                            )
                        } else {
                            val result = PluginResult(
                                PluginResult.Status.OK,
                                ""
                            )
                            result.keepCallback = false
                            callback.sendPluginResult(result)
                        }
                    }
                }
            }

            try {
                activeConversation.sendMessageAsync(
                    text,
                    object : MessageCallback {
                        override fun onMessage(message: Message) {
                            if (cancelRequested || terminal.get()) return

                            val chunk = message.toString()
                            if (chunk.isNotEmpty()) {
                                val result = PluginResult(
                                    PluginResult.Status.OK,
                                    chunk
                                )
                                result.keepCallback = true
                                callback.sendPluginResult(result)
                            }
                        }

                        override fun onDone() {
                            finishGeneration()
                        }

                        override fun onError(throwable: Throwable) {
                            finishGeneration(throwable)
                        }
                    }
                )
            } catch (e: Exception) {
                finishGeneration(e)
            }
        }
    }

    private fun unloadModel(callback: CallbackContext) {

        executor.execute {
            try {
                conversation?.close()
                conversation = null

                engine?.close()
                engine = null

                generating = false

                callback.success("AIRA local AI unloaded.")

            } catch (e: Exception) {
                callback.error(
                    e.message ?: "Could not unload model."
                )
            }
        }
    }
}
