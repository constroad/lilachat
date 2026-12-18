package expo.modules.videoshrink

import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.core.os.bundleOf
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File

private const val FRAME_QUALITY = 80
private const val MS_PER_SECOND = 1_000.0
private const val QUARTER_TURN = 90
private const val HALF_TURN = 180

class ShrinkRequest : Record {
  @Field val id: String = ""
  @Field val source: String = ""
  @Field val target: String = ""
  @Field val width: Int = 0
  @Field val height: Int = 0
  @Field val videoBitrate: Int = 0
  @Field val audioBitrate: Int = 0
}

/**
 * A gallery video made light before it goes up (José, 17/12): Media3
 * Transformer, the phone's own encoder, from disk to disk. The rules (which
 * ones, how big, when it is too slow) are shared with the web and live in
 * `shared/src/lighterVideo.ts`; this only reads, converts and stops.
 */
class VideoShrinkModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext) { "No Android context" }

  /** Only touched on the main thread, where Transformer lives. */
  private val jobs = mutableMapOf<String, ShrinkJob>()

  override fun definition() = ModuleDefinition {
    Name("VideoShrink")
    Events("onShrinkProgress")

    AsyncFunction("probe") { uri: String -> probe(uri) }

    AsyncFunction("frame") { uri: String, maxSide: Int -> frame(uri, maxSide) }

    AsyncFunction("shrink") { request: ShrinkRequest, promise: Promise ->
      val target = File(requireNotNull(Uri.parse(request.target).path) { "No target path" })
      val job = ShrinkJob(
        context,
        request,
        target,
        onProgress = { share -> sendEvent("onShrinkProgress", bundleOf("id" to request.id, "share" to share)) },
        onEnd = { failure ->
          jobs.remove(request.id)
          if (failure == null) {
            promise.resolve(mapOf("bytes" to target.length().toDouble()))
          } else {
            target.delete()
            promise.reject(CodedException("ERR_VIDEO_SHRINK", failure.message ?: "The video could not be converted", failure))
          }
        },
      )
      jobs[request.id] = job
      job.start()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancel") { id: String -> jobs[id]?.cancel() }.runOnQueue(Queues.MAIN)

    OnDestroy {
      Handler(Looper.getMainLooper()).post { jobs.values.toList().forEach { job -> job.cancel() } }
    }
  }

  /**
   * One frame of a local video as a small JPEG in the cache, answered as its `file://` address. Showing the video itself
   * in an image made the image loader read the whole file into memory (E2E 17/12: 90 MB per thumbnail, then a crash).
   */
  private fun frame(uri: String, maxSide: Int): String {
    val target = File(context.cacheDir, "video-frames/${uri.hashCode().toUInt()}-$maxSide.jpg")
    if (target.length() > 0) return Uri.fromFile(target).toString()
    val reader = MediaMetadataRetriever()
    try {
      reader.setDataSource(context, Uri.parse(uri))
      val picture = reader.getScaledFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, maxSide, maxSide)
        ?: throw CodedException("ERR_NO_FRAME", "The video has no frame to show", null)
      target.parentFile?.mkdirs()
      target.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, FRAME_QUALITY, it) }
      picture.recycle()
      return Uri.fromFile(target).toString()
    } finally {
      reader.release()
    }
  }

  private fun probe(uri: String): Map<String, Double> {
    val reader = MediaMetadataRetriever()
    try {
      reader.setDataSource(context, Uri.parse(uri))
      val read = { key: Int -> reader.extractMetadata(key)?.toDoubleOrNull() ?: 0.0 }
      val width = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
      val height = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
      val sideways = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION).toInt() % HALF_TURN == QUARTER_TURN
      return mapOf(
        "width" to if (sideways) height else width,
        "height" to if (sideways) width else height,
        "seconds" to read(MediaMetadataRetriever.METADATA_KEY_DURATION) / MS_PER_SECOND,
      )
    } finally {
      reader.release()
    }
  }
}
