package com.ykc.reeleditor

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.util.UnstableApi
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.util.UUID

class ClipSpec : Record {
  @Field val uri: String = ""
  @Field val start: Double = 0.0
  @Field val end: Double = 0.0
  @Field val speed: Double = 1.0
  @Field val volume: Double = 1.0
  @Field val fit: String = "fill"
}

class OverlaySpec : Record {
  @Field val text: String = ""
  @Field val cx: Double = 0.5
  @Field val cy: Double = 0.5
  @Field val size: Double = 0.08
  @Field val angle: Double = 0.0
  @Field val color: String = "#FFFFFF"
  @Field val background: String? = null
  @Field val boxOpacity: Double = 1.0
  @Field val font: String = "classic"
  @Field val align: String = "center"
  @Field val start: Double = 0.0
  @Field val end: Double? = null
}

class MusicSpec : Record {
  @Field val uri: String = ""
  @Field val offset: Double = 0.0
  @Field val volume: Double = 1.0
}

class ReelSpec : Record {
  @Field val width: Int = 720
  @Field val height: Int = 1280
  @Field val clips: List<ClipSpec> = emptyList()
  @Field val overlays: List<OverlaySpec> = emptyList()
  @Field val music: MusicSpec? = null
  @Field val colors: List<Double>? = null
}

internal class ReelException(code: String, message: String, cause: Throwable? = null) : CodedException(code, message, cause)

@UnstableApi
class ReelEditorModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var running: ReelExporter? = null
  private var pending: Promise? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun outputFile(extension: String): File {
    val folder = File(context.cacheDir, "reels").apply { mkdirs() }
    return File(folder, "${UUID.randomUUID()}.$extension")
  }

  override fun definition() = ModuleDefinition {
    Name("ReelEditor")
    Events("onProgress")
    // Goes up with VERSION in index.ts when the app needs newer native code.
    Constant("version") { 2 }

    AsyncFunction("probe") { uri: String ->
      withRetriever(uri) { media ->
        val rotation = media.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)
        val width = media.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
        val height = media.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
        val sideways = rotation == 90L || rotation == 270L
        mapOf(
          "duration" to media.number(MediaMetadataRetriever.METADATA_KEY_DURATION) / 1000.0,
          "width" to if (sideways) height else width,
          "height" to if (sideways) width else height,
          "hasVideo" to (media.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO) == "yes")
        )
      }
    }

    AsyncFunction("frames") { uri: String, times: List<Double>, maxSide: Int ->
      withRetriever(uri) { media ->
        times.map { seconds ->
          val frame = media.getFrameAtTime((seconds * 1_000_000).toLong(), MediaMetadataRetriever.OPTION_CLOSEST)
            ?: media.getFrameAtTime((seconds * 1_000_000).toLong(), MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
            ?: throw ReelException("ERR_REEL_FRAME", "A picture couldn’t be taken from this video.")
          val scale = minOf(1f, maxSide.toFloat() / maxOf(frame.width, frame.height))
          val scaled = if (scale < 1f) {
            Bitmap.createScaledBitmap(frame, (frame.width * scale).toInt().coerceAtLeast(1), (frame.height * scale).toInt().coerceAtLeast(1), true)
          } else frame
          val file = outputFile("jpg")
          file.outputStream().use { scaled.compress(Bitmap.CompressFormat.JPEG, 86, it) }
          if (scaled !== frame) scaled.recycle()
          frame.recycle()
          Uri.fromFile(file).toString()
        }
      }
    }

    // Transformer has to be created and used on one Looper thread.
    AsyncFunction("exportReel") { spec: ReelSpec, promise: Promise ->
      if (running != null) {
        promise.reject(ReelException("ERR_REEL_BUSY", "Another video is still being created."))
        return@AsyncFunction
      }
      val file = outputFile("mp4")
      pending = promise
      try {
        running = ReelExporter(context, main, spec, file,
          onProgress = { sendEvent("onProgress", mapOf("progress" to it)) },
          onDone = { error ->
            running = null
            val waiting = pending
            pending = null
            if (error == null) waiting?.resolve(Uri.fromFile(file).toString())
            else {
              file.delete()
              waiting?.reject(ReelException("ERR_REEL_EXPORT", "The video couldn’t be created. Please try again.", error))
            }
          }).also { it.start() }
      } catch (error: Exception) {
        running = null
        pending = null
        file.delete()
        promise.reject(ReelException("ERR_REEL_EXPORT", "The video couldn’t be created. Please try again.", error))
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancel") { cancelRunning() }.runOnQueue(Queues.MAIN)

    OnDestroy { main.post { cancelRunning() } }
  }

  private fun cancelRunning() {
    val exporter = running ?: return
    running = null
    exporter.cancel()
    pending?.reject(ReelException("ERR_REEL_CANCELLED", "Cancelled"))
    pending = null
  }

  private fun <T> withRetriever(uri: String, block: (MediaMetadataRetriever) -> T): T {
    val media = MediaMetadataRetriever()
    try {
      media.setDataSource(context, Uri.parse(uri))
      return block(media)
    } catch (error: CodedException) {
      throw error
    } catch (error: Exception) {
      throw ReelException("ERR_REEL_OPEN", "This file couldn’t be opened on your phone.", error)
    } finally {
      media.release()
    }
  }

  private fun MediaMetadataRetriever.number(key: Int): Long = extractMetadata(key)?.toLongOrNull() ?: 0L
}
