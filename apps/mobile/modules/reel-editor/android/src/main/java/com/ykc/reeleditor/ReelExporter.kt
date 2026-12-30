package com.ykc.reeleditor

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.util.Log
import androidx.media3.common.C
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.ChannelMixingAudioProcessor
import androidx.media3.common.audio.ChannelMixingMatrix
import androidx.media3.common.audio.SpeedChangingAudioProcessor
import androidx.media3.common.audio.SpeedProvider
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.FrameDropEffect
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.RgbMatrix
import androidx.media3.effect.SpeedChangeEffect
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import com.facebook.react.common.assets.ReactFontManager
import java.io.File
import kotlin.math.ceil

private const val BITRATE = 5_000_000
private const val FRAME_RATE = 30
private const val MIN_MUSIC_MS = 500L

/** One export. Create, start and cancel it on the thread that owns [handler]. */
@UnstableApi
internal class ReelExporter(
  private val context: Context,
  private val handler: Handler,
  private val spec: ReelSpec,
  private val output: File,
  private val onProgress: (Double) -> Unit,
  private val onDone: (Throwable?) -> Unit
) {
  private val transformer: Transformer = Transformer.Builder(context)
    .setVideoMimeType(MimeTypes.VIDEO_H264)
    .setAudioMimeType(MimeTypes.AUDIO_AAC)
    .setEncoderFactory(
      DefaultEncoderFactory.Builder(context)
        .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(BITRATE).build())
        .build()
    )
    .addListener(object : Transformer.Listener {
      override fun onCompleted(composition: Composition, exportResult: ExportResult) = finish(null)
      override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) = finish(exportException)
    })
    .build()

  private val progress = ProgressHolder()
  private val poll = object : Runnable {
    override fun run() {
      if (transformer.getProgress(progress) == Transformer.PROGRESS_STATE_AVAILABLE) onProgress(progress.progress / 100.0)
      handler.postDelayed(this, 250)
    }
  }

  fun start() {
    transformer.start(composition(), output.absolutePath)
    handler.post(poll)
  }

  fun cancel() {
    handler.removeCallbacks(poll)
    transformer.cancel()
    output.delete()
  }

  private fun finish(error: Throwable?) {
    handler.removeCallbacks(poll)
    if (error != null) Log.w("ReelEditor", "Export failed", error)
    onDone(error)
  }

  private fun composition(): Composition {
    val clips = spec.clips.map(::clip)
    // Clips without sound are filled with silence, so sound stays in step.
    val sequences = mutableListOf(EditedMediaItemSequence.withAudioAndVideoFrom(clips))
    spec.music?.let { music ->
      music(music).takeIf { it.isNotEmpty() }?.let { sequences += EditedMediaItemSequence.withAudioFrom(it) }
    }
    val effects = mutableListOf<Effect>()
    spec.colors?.takeIf { it.size == 12 }?.let { effects += ColorFilter(it) }
    if (spec.overlays.isNotEmpty()) effects += OverlayEffect(listOf(TimedOverlay(spec.overlays, ::drawOverlays)))
    return Composition.Builder(sequences)
      .setEffects(Effects(emptyList(), effects))
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
      .build()
  }

  private fun clip(clip: ClipSpec): EditedMediaItem {
    val source = MediaItem.Builder().setUri(Uri.parse(clip.uri))
      .setClippingConfiguration(
        MediaItem.ClippingConfiguration.Builder()
          .setStartPositionMs((clip.start * 1000).toLong())
          .setEndPositionMs((clip.end * 1000).toLong())
          .build()
      ).build()
    val layout = if (clip.fit == "fit") Presentation.LAYOUT_SCALE_TO_FIT else Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP
    val frame = Presentation.createForWidthAndHeight(spec.width, spec.height, layout)
    val audio = mutableListOf<AudioProcessor>()
    val video = mutableListOf<Effect>()
    if (clip.speed != 1.0) {
      // Not setSpeed or createExperimentalSpeedChangingEffect: in Media3 1.9.1 both give a faster clip that isn't
      // the first times before the clip in front of it, and the encoder then drops its picture.
      val speed = ConstantSpeed(clip.speed.toFloat())
      audio += SpeedChangingAudioProcessor(speed)
      video += SpeedChangeEffect(speed)
      if (clip.speed > 1) video += FrameDropEffect.createDefaultFrameDropEffect(FRAME_RATE.toFloat())
    }
    audio += volume(clip.volume)
    video += frame
    return EditedMediaItem.Builder(source)
      .setFrameRate(FRAME_RATE)
      .setRemoveAudio(clip.volume <= 0.0)
      .setEffects(Effects(audio, video))
      .build()
  }

  /** The song as often as it fits, cut where the reel ends. A looping sequence would count clips before their speed change. */
  private fun music(music: MusicSpec): List<EditedMediaItem> {
    val uri = Uri.parse(music.uri)
    val media = MediaMetadataRetriever()
    val length = try {
      media.setDataSource(context, uri)
      media.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
    } finally {
      media.release()
    }
    val start = (music.offset * 1000).toLong()
    val round = length - start
    var left = (spec.clips.sumOf { (it.end - it.start) / it.speed } * 1000).toLong()
    val items = mutableListOf<EditedMediaItem>()
    // A very short sound plays once instead of hundreds of times.
    while (left > 0 && round > 0 && (items.isEmpty() || round >= MIN_MUSIC_MS)) {
      val source = MediaItem.Builder().setUri(uri)
        .setClippingConfiguration(
          MediaItem.ClippingConfiguration.Builder().setStartPositionMs(start).setEndPositionMs(start + minOf(round, left)).build()
        ).build()
      items += EditedMediaItem.Builder(source).setRemoveVideo(true).setEffects(Effects(volume(music.volume), emptyList())).build()
      left -= round
    }
    return items
  }

  private fun volume(level: Double): List<AudioProcessor> {
    if (level >= 1.0) return emptyList()
    return listOf(ChannelMixingAudioProcessor().apply {
      for (channels in 1..2) putChannelMixingMatrix(ChannelMixingMatrix.createForConstantGain(channels, channels).scaleBy(level.toFloat()))
    })
  }

  private fun typeface(font: String): Typeface = when (font) {
    "elegant" -> Typeface.create(Typeface.SERIF, Typeface.BOLD)
    "typewriter" -> Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    "script" -> Typeface.create("cursive", Typeface.BOLD)
    else -> runCatching {
      ReactFontManager.getInstance().getTypeface(if (font == "clean") "Poppins" else "PoppinsBold", Typeface.NORMAL, context.assets)
    }.getOrDefault(Typeface.DEFAULT_BOLD)
  }

  /** Text and stickers on one see-through picture the size of the frame. Mirrors overlay-text.tsx. */
  private fun drawOverlays(overlays: List<OverlaySpec>): Bitmap {
    val bitmap = Bitmap.createBitmap(spec.width, spec.height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    for (overlay in overlays) {
      val size = (overlay.size * spec.width).toFloat()
      val paint = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
        typeface = typeface(overlay.font)
        textSize = size
        color = Color.parseColor(overlay.color)
        if (overlay.background == null) setShadowLayer(size * 0.12f, 0f, size * 0.03f, 0x99000000.toInt())
      }
      val padding = size * 0.35f
      val limit = (spec.width * 0.86f - padding * 2).toInt()
      val wanted = overlay.text.split("\n").maxOf { ceil(paint.measureText(it)).toInt() }
      val width = wanted.coerceIn(1, limit)
      val metrics = paint.fontMetrics
      val alignment = when (overlay.align) {
        "left" -> Layout.Alignment.ALIGN_NORMAL
        "right" -> Layout.Alignment.ALIGN_OPPOSITE
        else -> Layout.Alignment.ALIGN_CENTER
      }
      val layout = StaticLayout.Builder.obtain(overlay.text, 0, overlay.text.length, paint, width)
        .setAlignment(alignment)
        .setIncludePad(false)
        .setLineSpacing(size * 1.3f - (metrics.descent - metrics.ascent), 1f)
        .build()
      canvas.save()
      canvas.translate((overlay.cx * spec.width).toFloat(), (overlay.cy * spec.height).toFloat())
      canvas.rotate(overlay.angle.toFloat())
      canvas.translate(-width / 2f, -layout.height / 2f)
      overlay.background?.let {
        val box = RectF(-padding, -padding * 0.5f, width + padding, layout.height + padding * 0.5f)
        canvas.drawRoundRect(box, size * 0.3f, size * 0.3f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
          color = Color.parseColor(it)
          alpha = (overlay.boxOpacity * 255).toInt().coerceIn(0, 255)
        })
      }
      layout.draw(canvas)
      canvas.restore()
    }
    return bitmap
  }
}

/** Draws again only when a text or sticker appears or goes. */
@UnstableApi
private class TimedOverlay(private val items: List<OverlaySpec>, private val draw: (List<OverlaySpec>) -> Bitmap) : BitmapOverlay() {
  private var shown: List<OverlaySpec>? = null
  private var picture: Bitmap? = null

  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    val seconds = presentationTimeUs / 1_000_000.0
    val now = items.filter { item -> seconds >= item.start - 0.02 && item.end.let { it == null || seconds < it } }
    picture?.let { if (now == shown) return it }
    shown = now
    return draw(now).also { picture = it }
  }
}

/** Rows of [r, g, b, offset], as made by lookMatrix in reel-look.ts, turned into OpenGL's column order. */
@UnstableApi
private class ColorFilter(rows: List<Double>) : RgbMatrix {
  private val matrix = FloatArray(16) { i ->
    val column = i / 4
    val row = i % 4
    if (row == 3) (if (column == 3) 1f else 0f) else rows[row * 4 + column].toFloat()
  }

  override fun getMatrix(presentationTimeUs: Long, useHdr: Boolean) = matrix
}

@UnstableApi
private class ConstantSpeed(private val speed: Float) : SpeedProvider {
  override fun getSpeed(timeUs: Long) = speed
  override fun getNextSpeedChangeTimeUs(timeUs: Long) = C.TIME_UNSET
}
