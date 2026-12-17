package expo.modules.videoshrink

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.AudioEncoderSettings
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.InAppMp4Muxer
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import java.io.File
import java.util.concurrent.CancellationException

private const val REPORT_EVERY_MS = 500L
private const val WHOLE = 100.0

/** One conversion, all of it on the main thread (Transformer asks for a single one). It ends once, by itself or by `cancel`. */
@OptIn(UnstableApi::class)
internal class ShrinkJob(
  private val context: Context,
  private val request: ShrinkRequest,
  private val target: File,
  private val onProgress: (share: Double) -> Unit,
  private val onEnd: (failure: Exception?) -> Unit,
) {
  private val main = Handler(Looper.getMainLooper())
  private val progress = ProgressHolder()
  private var reached = 0.0
  private var ended = false
  private var transformer: Transformer? = null

  private val report = object : Runnable {
    override fun run() {
      if (ended) return
      if (transformer?.getProgress(progress) == Transformer.PROGRESS_STATE_AVAILABLE) reached = progress.progress / WHOLE
      onProgress(reached)
      main.postDelayed(this, REPORT_EVERY_MS)
    }
  }

  fun start() {
    try {
      transformer = build().also { it.start(composition(), target.path) }
      main.postDelayed(report, REPORT_EVERY_MS)
    } catch (error: Exception) {
      finish(error)
    }
  }

  fun cancel() {
    if (ended) return
    transformer?.cancel()
    finish(CancellationException("canceled"))
  }

  private fun finish(failure: Exception?) {
    if (ended) return
    ended = true
    main.removeCallbacks(report)
    onEnd(failure)
  }

  private fun build(): Transformer {
    val encoders = DefaultEncoderFactory.Builder(context)
      .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(request.videoBitrate).build())
      .setRequestedAudioEncoderSettings(AudioEncoderSettings.Builder().setBitrate(request.audioBitrate).build())
      .build()
    return Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(encoders)
      // This one leaves room for the index at the start: the video plays while it downloads.
      .setMuxerFactory(InAppMp4Muxer.Factory())
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) = finish(null)

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) = finish(exportException)
      })
      .build()
  }

  private fun composition(): Composition {
    val fit = Presentation.createForWidthAndHeight(request.width, request.height, Presentation.LAYOUT_SCALE_TO_FIT)
    val video = EditedMediaItem.Builder(MediaItem.fromUri(Uri.parse(request.source)))
      .setEffects(Effects(emptyList(), listOf(fit)))
      .build()
    return Composition.Builder(EditedMediaItemSequence.Builder(video).build())
      // An HDR clip of a new phone is brought to normal color: most screens that open it have no other.
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
      .build()
  }
}
