package expo.modules.armeasure

import android.opengl.GLES20
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer

private const val VERTEX = """
attribute vec2 aPos;
attribute vec2 aUv;
varying vec2 vUv;
void main() { vUv = aUv; gl_Position = vec4(aPos, 0.0, 1.0); }
"""
/** The magnified image in a circle with a white ring and a cross at its center. */
private const val FRAGMENT = """
precision mediump float;
uniform sampler2D uTexture;
uniform vec2 uCenter;
varying vec2 vUv;
void main() {
  vec2 d = vUv - vec2(0.5);
  float r = length(d);
  if (r > 0.5) discard;
  if (r > 0.465) { gl_FragColor = vec4(1.0); return; }
  vec2 c = vUv - uCenter;
  bool arm = (abs(c.x) < 0.006 && abs(c.y) > 0.03 && abs(c.y) < 0.12) || (abs(c.y) < 0.006 && abs(c.x) > 0.03 && abs(c.x) < 0.12);
  gl_FragColor = arm ? vec4(1.0) : texture2D(uTexture, vUv);
}
"""
/** The loupe is 132 dp wide and shows the image 2.6 times bigger, above the finger (below near the top). */
private const val LOUPE_DP = 132f
private const val ZOOM = 2.6f
private const val OFFSET_DP = 118f
private const val FLOATS = 4

/**
 * José 23/12 («toco un punto y se marca otro»): while the finger is held on the camera, a loupe
 * shows what is under it, bigger, with a cross on the exact point that will be marked. It copies
 * the frame just drawn (camera and trace), so the corners and the reticle show in it too.
 */
class LoupeOverlay(private val density: Float) {
  private var program = 0
  private var position = 0
  private var uv = 0
  private var center = 0
  private var texture = 0
  private var side = 0
  private val quad: FloatBuffer = ByteBuffer.allocateDirect(6 * FLOATS * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()

  fun create() {
    program = GLES20.glCreateProgram()
    GLES20.glAttachShader(program, shader(GLES20.GL_VERTEX_SHADER, VERTEX))
    GLES20.glAttachShader(program, shader(GLES20.GL_FRAGMENT_SHADER, FRAGMENT))
    GLES20.glLinkProgram(program)
    position = GLES20.glGetAttribLocation(program, "aPos")
    uv = GLES20.glGetAttribLocation(program, "aUv")
    center = GLES20.glGetUniformLocation(program, "uCenter")
    val ids = IntArray(1)
    GLES20.glGenTextures(1, ids, 0)
    texture = ids[0]
    side = 0
  }

  /** `at` is the finger in the view's pixels (y down); `target` is the point that will be marked (the snap may move it). */
  fun draw(at: FloatArray, target: FloatArray?, width: Int, height: Int) {
    val loupe = LOUPE_DP * density
    val grab = (loupe / ZOOM).toInt().coerceAtLeast(2)
    // The frame's pixels around the finger: GL counts rows from the bottom.
    val left = (at[0] - grab / 2f).toInt().coerceIn(0, (width - grab).coerceAtLeast(0))
    val bottom = (height - at[1] - grab / 2f).toInt().coerceIn(0, (height - grab).coerceAtLeast(0))
    GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texture)
    if (side != grab) {
      GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGB, grab, grab, 0, GLES20.GL_RGB, GLES20.GL_UNSIGNED_BYTE, null)
      GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
      GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
      GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
      GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
      side = grab
    }
    GLES20.glCopyTexSubImage2D(GLES20.GL_TEXTURE_2D, 0, 0, 0, left, bottom, grab, grab)
    // Where the marked point falls inside the grabbed square (u right, v up).
    val point = target ?: at
    val u = ((point[0] - left) / grab).coerceIn(0f, 1f)
    val v = ((height - point[1] - bottom) / grab).coerceIn(0f, 1f)
    val above = at[1] - OFFSET_DP * density - loupe / 2f > 0f
    val cx = at[0].coerceIn(loupe / 2f, width - loupe / 2f)
    val cy = if (above) at[1] - OFFSET_DP * density else at[1] + OFFSET_DP * density
    quadAt(cx, cy, loupe, width, height)
    GLES20.glUseProgram(program)
    GLES20.glDisable(GLES20.GL_DEPTH_TEST)
    GLES20.glUniform2f(center, u, v)
    quad.position(0)
    GLES20.glEnableVertexAttribArray(position)
    GLES20.glVertexAttribPointer(position, 2, GLES20.GL_FLOAT, false, FLOATS * 4, quad)
    quad.position(2)
    GLES20.glEnableVertexAttribArray(uv)
    GLES20.glVertexAttribPointer(uv, 2, GLES20.GL_FLOAT, false, FLOATS * 4, quad)
    GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, 6)
    GLES20.glDisableVertexAttribArray(position)
    GLES20.glDisableVertexAttribArray(uv)
    GLES20.glEnable(GLES20.GL_DEPTH_TEST)
  }

  /** A square of `size` pixels centered at (cx, cy) (y down), in clip space, with its texture corners. */
  private fun quadAt(cx: Float, cy: Float, size: Float, width: Int, height: Int) {
    val x0 = (cx - size / 2f) / width * 2f - 1f
    val x1 = (cx + size / 2f) / width * 2f - 1f
    val y0 = 1f - (cy + size / 2f) / height * 2f
    val y1 = 1f - (cy - size / 2f) / height * 2f
    quad.clear()
    floatArrayOf(x0, y0, 0f, 0f, x1, y0, 1f, 0f, x0, y1, 0f, 1f, x0, y1, 0f, 1f, x1, y0, 1f, 0f, x1, y1, 1f, 1f).forEach { quad.put(it) }
  }

  private fun shader(type: Int, source: String): Int = GLES20.glCreateShader(type).also {
    GLES20.glShaderSource(it, source)
    GLES20.glCompileShader(it)
  }
}
