package com.aira.shell

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Handler
import android.os.Looper
import com.k2fsa.sherpa.onnx.GenerationConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsPocketModelConfig
import java.io.File
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors

// Estelle ki awaaz: Kyutai Pocket TTS, phone par offline
object Voice {
    private const val NAME = "sherpa-onnx-pocket-tts-int8-2026-01-26"
    private const val URL_MODEL = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$NAME.tar.bz2"

    private val worker = Executors.newSingleThreadExecutor()
    private var engine: OfflineTts? = null
    @Volatile private var turn = 0

    private fun dir(context: Context) = File(context.filesDir, NAME)
    fun ready(context: Context) = File(context.filesDir, "voice.ok").exists()

    fun install(context: Context): String {
        if (ready(context)) return "Voice is already installed."
        val archive = File(context.cacheDir, "voice.tar.bz2")
        try {
            URL(URL_MODEL).openStream().use { input -> archive.outputStream().use { input.copyTo(it) } }
            val tar = ProcessBuilder("/system/bin/tar", "-xjf", archive.absolutePath, "-C",
                context.filesDir.absolutePath).redirectErrorStream(true).start()
            val log = tar.inputStream.bufferedReader().readText()
            if (tar.waitFor() != 0) throw Exception("Extract failed: $log")
            File(context.filesDir, "voice.ok").writeText(NAME)
            return "Voice installed."
        } finally {
            archive.delete()
        }
    }

    fun stop() { turn++ }

    fun speak(context: Context, text: String, done: () -> Unit) {
        val mine = ++turn
        worker.execute {
            try {
                val tts = engine ?: load(context).also { engine = it }
                val (reference, rate) = readWav(context)
                // Ek-ek sentence, taaki pehli awaaz jaldi aaye
                for (part in text.split(Regex("(?<=[.!?\\n])\\s+")).filter { it.any(Char::isLetterOrDigit) }) {
                    if (mine != turn) return@execute
                    val audio = tts.generateWithConfig(part,
                        GenerationConfig(referenceAudio = reference, referenceSampleRate = rate))
                    play(audio.samples, audio.sampleRate, mine)
                }
            } catch (e: Throwable) {
                android.util.Log.e("AiraVoice", "speak failed", e)
            }
            if (mine == turn) Handler(Looper.getMainLooper()).post { done() }
        }
    }

    private fun load(context: Context): OfflineTts {
        val d = dir(context).absolutePath
        val pocket = OfflineTtsPocketModelConfig(
            lmFlow = "$d/lm_flow.int8.onnx", lmMain = "$d/lm_main.int8.onnx",
            encoder = "$d/encoder.onnx", decoder = "$d/decoder.int8.onnx",
            textConditioner = "$d/text_conditioner.onnx",
            vocabJson = "$d/vocab.json", tokenScoresJson = "$d/token_scores.json")
        return OfflineTts(config = OfflineTtsConfig(model = OfflineTtsModelConfig(pocket = pocket, numThreads = 4)))
    }

    private fun readWav(context: Context): Pair<FloatArray, Int> {
        val bytes = context.assets.open("aira/estelle.wav").use { it.readBytes() }
        val data = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        var at = 12
        while (at + 8 < bytes.size && String(bytes, at, 4) != "data") at += 8 + data.getInt(at + 4)
        val count = minOf(data.getInt(at + 4), bytes.size - at - 8) / 2
        return Pair(FloatArray(count) { data.getShort(at + 8 + it * 2) / 32768f }, data.getInt(24))
    }

    private fun play(samples: FloatArray, rate: Int, mine: Int) {
        if (samples.isEmpty()) return
        val track = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(rate)
                .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setBufferSizeInBytes(rate * 2)
            .build()
        try {
            track.play()
            var at = 0
            while (at < samples.size && mine == turn) {
                val sent = track.write(samples, at, minOf(2400, samples.size - at), AudioTrack.WRITE_BLOCKING)
                if (sent <= 0) break
                at += sent
            }
            while (mine == turn && track.playbackHeadPosition < at) Thread.sleep(40)
        } finally {
            track.release()
        }
    }
}
