package expo.modules.pdfpages

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import kotlin.math.roundToInt

/** Bitmap ceiling per page: past it the page is drawn smaller instead of running out of memory. */
private const val MAX_PIXELS = 6_000_000
private const val JPEG_QUALITY = 88
/** A detail tile is at most this many pixels on a side (JS asks for 512). */
private const val MAX_TILE_SIDE = 1024
/** The widest a page is drawn for its detail (JS caps it the same, `PDF_DETAIL_MAX_WIDTH`). */
private const val MAX_TILE_PAGE_WIDTH = 32_768

/**
 * PDFs inside Lilachat (pending 7): Android's PdfRenderer draws each page to a
 * JPEG in the cache, only when the screen asks for it, and the viewer shows it
 * as an image. PdfRenderer opens one page at a time and is not thread-safe, so
 * everything runs on one worker thread.
 */
class PdfPagesModule : Module() {
  private class OpenDocument(val descriptor: ParcelFileDescriptor, val renderer: PdfRenderer, val folder: File)

  private val context get() = requireNotNull(appContext.reactContext) { "No Android context" }
  private val worker = Executors.newSingleThreadExecutor()
  private val documents = ConcurrentHashMap<String, OpenDocument>()
  /** Tiles the screen no longer shows while they waited for the worker: skipped instead of drawn. */
  private val forgotten = ConcurrentHashMap.newKeySet<String>()

  override fun definition() = ModuleDefinition {
    Name("PdfPages")

    /** Opens a local PDF (`file://`) and answers its id and the size of every page. */
    AsyncFunction("open") { uri: String, promise: Promise ->
      worker.execute {
        try {
          val file = File(requireNotNull(Uri.parse(uri).path) { "Not a file uri" })
          val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
          val renderer = try {
            PdfRenderer(descriptor)
          } catch (error: Exception) {
            descriptor.close()
            throw error
          }
          val pages = (0 until renderer.pageCount).map { index ->
            val page = renderer.openPage(index)
            try {
              mapOf("width" to page.width, "height" to page.height)
            } finally {
              page.close()
            }
          }
          val id = UUID.randomUUID().toString()
          val folder = File(context.cacheDir, "pdf-pages/$id").apply { mkdirs() }
          documents[id] = OpenDocument(descriptor, renderer, folder)
          promise.resolve(mapOf("id" to id, "pages" to pages))
        } catch (error: SecurityException) {
          // A password-protected PDF: PdfRenderer cannot open it.
          promise.reject("ERR_PDF_PROTECTED", "This PDF has a password", error)
        } catch (error: Exception) {
          promise.reject("ERR_PDF_OPEN", error.message ?: "Could not open the PDF", error)
        }
      }
    }

    /** Draws one page `width` pixels wide on white; a page already drawn at that width is reused. */
    AsyncFunction("renderPage") { id: String, index: Int, width: Int, promise: Promise ->
      worker.execute {
        val document = documents[id]
        if (document == null) {
          promise.reject("ERR_PDF_CLOSED", "The PDF is closed", null)
          return@execute
        }
        try {
          promise.resolve(render(document, index, width))
        } catch (error: Exception) {
          promise.reject("ERR_PDF_RENDER", error.message ?: "Could not draw the page", error)
        }
      }
    }

    /**
     * Draws one square of a page drawn `pageWidth` pixels wide (José 29/12: up to 1600 %): `region` is
     * [x, y, width, height] in those pixels. Only what is on screen is drawn, so a plan stays sharp without a page
     * bitmap of hundreds of megabytes. PNG: thin lines of a plan stay crisp.
     */
    AsyncFunction("renderTile") { id: String, index: Int, pageWidth: Int, region: List<Int>, promise: Promise ->
      val key = tileKey(id, index, pageWidth, region)
      forgotten.remove(key)
      worker.execute {
        val document = documents[id]
        when {
          document == null -> promise.reject("ERR_PDF_CLOSED", "The PDF is closed", null)
          forgotten.remove(key) -> promise.reject("ERR_PDF_TILE_FORGOTTEN", "The tile left the screen", null)
          else -> try {
            promise.resolve(renderTile(document, index, pageWidth, region))
          } catch (error: Exception) {
            promise.reject("ERR_PDF_RENDER", error.message ?: "Could not draw the tile", error)
          }
        }
      }
    }

    /** A tile that left the screen before it was drawn: the worker skips it. */
    Function("forgetTile") { id: String, index: Int, pageWidth: Int, region: List<Int> ->
      forgotten.add(tileKey(id, index, pageWidth, region))
    }

    /** Closes the PDF and deletes its drawn pages. */
    AsyncFunction("close") { id: String ->
      worker.execute {
        documents.remove(id)?.let(::release)
        forgotten.removeIf { key -> key.startsWith("$id/") }
      }
    }

    OnDestroy {
      worker.execute {
        documents.values.forEach(::release)
        documents.clear()
      }
    }
  }

  private fun render(document: OpenDocument, index: Int, requestedWidth: Int): Map<String, Any> {
    val page = document.renderer.openPage(index)
    try {
      val ratio = page.height.toDouble() / page.width.coerceAtLeast(1)
      var width = requestedWidth.coerceAtLeast(1)
      if (width * width * ratio > MAX_PIXELS) width = Math.sqrt(MAX_PIXELS / ratio).toInt()
      val height = (width * ratio).roundToInt().coerceAtLeast(1)
      val target = File(document.folder, "$index-$width.jpg")
      if (!target.exists()) {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        try {
          // PDF pages are transparent: without white the text sits on black.
          bitmap.eraseColor(Color.WHITE)
          page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          FileOutputStream(target).use { stream -> bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, stream) }
        } finally {
          bitmap.recycle()
        }
      }
      return mapOf("uri" to Uri.fromFile(target).toString(), "width" to width, "height" to height)
    } finally {
      page.close()
    }
  }

  private fun tileKey(id: String, index: Int, pageWidth: Int, region: List<Int>) = "$id/$index-t$pageWidth-${region.joinToString("-")}"

  private fun renderTile(document: OpenDocument, index: Int, requestedPageWidth: Int, region: List<Int>): Map<String, Any> {
    require(region.size == 4) { "A tile needs x, y, width and height" }
    val (x, y, width, height) = region
    require(width in 1..MAX_TILE_SIDE && height in 1..MAX_TILE_SIDE && x >= 0 && y >= 0) { "Bad tile" }
    val pageWidth = requestedPageWidth.coerceIn(1, MAX_TILE_PAGE_WIDTH)
    val target = File(document.folder, "$index-t$pageWidth-$x-$y-$width-$height.png")
    if (!target.exists()) {
      val page = document.renderer.openPage(index)
      try {
        val scale = pageWidth.toFloat() / page.width.coerceAtLeast(1)
        val matrix = Matrix().apply {
          setScale(scale, scale)
          postTranslate(-x.toFloat(), -y.toFloat())
        }
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        try {
          bitmap.eraseColor(Color.WHITE)
          page.render(bitmap, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          FileOutputStream(target).use { stream -> bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream) }
        } finally {
          bitmap.recycle()
        }
      } finally {
        page.close()
      }
    }
    return mapOf("uri" to Uri.fromFile(target).toString(), "width" to width, "height" to height)
  }

  private fun release(document: OpenDocument) {
    runCatching { document.renderer.close() }
    runCatching { document.descriptor.close() }
    document.folder.deleteRecursively()
  }
}
