package expo.modules.llamadaentrante

import android.app.ActivityManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import java.net.HttpURLConnection
import org.json.JSONObject
import java.net.URL
import kotlin.concurrent.thread

/**
 * El servicio de FCM de la app (FL8.1). EXTIENDE al de expo-notifications: la
 * llamada (`tipo: llamada`) y su fin se atienden acá, aun con la app cerrada;
 * todo lo demás sigue al delegado de expo como siempre.
 */
class ServicioDeAvisos : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val data = remoteMessage.data
    when (data["tipo"]) {
      // Con la app adelante la llamada la dibuja la app (llega por el socket).
      "llamada" -> if (!appAdelante()) DatosDeLlamada.desdePush(data, this)?.let { AvisoDeLlamada.mostrar(this, it) }
      "llamada-fin" -> data["chatId"]?.let { AvisoDeLlamada.quitar(this, it) }
      // FL8.2: el mensaje se acusa (doble check) y se dibuja desde acá.
      // José 15/12: the ack says how FCM delivered it (a HIGH push held by Android arrives as normal).
      "mensaje" -> MensajeRecibido.desdePush(data)?.copy(fcm = "${nombreDePrioridad(remoteMessage.priority)}/${nombreDePrioridad(remoteMessage.originalPriority)}")?.let { AvisoDeMensaje.recibir(this, it, appAdelante()) }
      // José 15/12: the chat was read elsewhere; its notice and its count go, even with the app closed.
      "leido" -> data["chatId"]?.let { AvisoDeMensaje.readElsewhere(this, it, data["seq"]?.toIntOrNull() ?: Int.MAX_VALUE) }
      // Pending 63: a reminder rings full screen, even locked.
      "recordatorio" -> ReminderAlarmData.fromPush(data)?.let { ReminderAlarm.show(this, it) }
      else -> super.onMessageReceived(remoteMessage)
    }
  }

  private fun nombreDePrioridad(prioridad: Int) = when (prioridad) {
    RemoteMessage.PRIORITY_HIGH -> "high"
    RemoteMessage.PRIORITY_NORMAL -> "normal"
    else -> "unknown"
  }

  private fun appAdelante(): Boolean {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    return info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }
}

/**
 * «Rechazar» en la notificación. Con el token del push se rechaza por HTTP,
 * sin abrir la app; si la app está viva, además se le avisa a JS para que
 * cierre su pantalla de llamada.
 */
class ReceptorDeLlamada : BroadcastReceiver() {
  override fun onReceive(contexto: Context, intent: Intent) {
    // «Colgar» en la llamada en curso (FL11): JS cuelga; el servicio se va con la llamada.
    if (intent.action == ServicioDeLlamada.ACCION_COLGAR) {
      intent.getStringExtra(AvisoDeLlamada.EXTRA_CHAT)?.let { Puente.emitir(it, "colgar") }
      ServicioDeLlamada.detener(contexto)
      return
    }
    if (intent.action == AvisoDeLlamada.ACTION_ANSWER_LOCKED) return answerLocked(contexto, intent)
    if (intent.action != AvisoDeLlamada.ACCION_RECHAZAR) return
    val chatId = intent.getStringExtra(AvisoDeLlamada.EXTRA_CHAT) ?: return
    AvisoDeLlamada.quitar(contexto, chatId)
    Tono.detener()
    Puente.emitir(chatId, "rechazar")
    val token = intent.getStringExtra(AvisoDeLlamada.EXTRA_RECHAZO)
    val servidor = Preferencias.servidor(contexto)
    if (token.isNullOrEmpty() || servidor.isNullOrEmpty()) return
    val pendiente = goAsync()
    thread {
      try {
        Http.postearToken("${servidor.trimEnd('/')}/api/calls/rechazar", token)
      } catch (_: Exception) {
        // Sin red el rechazo no llega: a quien llama le vence el timbre igual.
      } finally {
        pendiente.finish()
      }
    }
  }

  /** Backlog 114: «Contestar» on the lock screen. The caller hears «answering» by HTTP before the code is typed. */
  private fun answerLocked(context: Context, intent: Intent) {
    AvisoDeLlamada.showAnswering(context, intent)
    val token = intent.getStringExtra(AvisoDeLlamada.EXTRA_RECHAZO)
    val server = Preferencias.servidor(context)
    if (token.isNullOrEmpty() || server.isNullOrEmpty()) return
    val pending = goAsync()
    thread {
      try {
        Http.postearToken("${server.trimEnd('/')}/api/calls/answering", token)
      } catch (_: Exception) {
        // Without network the caller waits for the 30 s ring; JS says it by socket when it comes up.
      } finally {
        pending.finish()
      }
    }
  }
}

/** Un POST con `{token}`: rechazar una llamada, acusar un mensaje. */
object Http {
  /** Un POST con un cuerpo JSON: responder desde el aviso (FL11). Devuelve el código HTTP. */
  fun postearJson(url: String, cuerpo: JSONObject): Int {
    val conexion = URL(url).openConnection() as HttpURLConnection
    try {
      conexion.requestMethod = "POST"
      conexion.connectTimeout = 8_000
      conexion.readTimeout = 8_000
      conexion.doOutput = true
      conexion.setRequestProperty("Content-Type", "application/json")
      conexion.outputStream.use { it.write(cuerpo.toString().toByteArray()) }
      return conexion.responseCode
    } finally {
      conexion.disconnect()
    }
  }

  fun postearToken(url: String, token: String, fcm: String = "") {
    val conexion = URL(url).openConnection() as HttpURLConnection
    try {
      conexion.requestMethod = "POST"
      conexion.connectTimeout = 8_000
      conexion.readTimeout = 8_000
      conexion.doOutput = true
      conexion.setRequestProperty("Content-Type", "application/json")
      val cuerpo = JSONObject().put("token", token).apply { if (fcm.isNotBlank()) put("fcm", fcm) }.toString()
      conexion.outputStream.use { it.write(cuerpo.toByteArray()) }
      conexion.responseCode
    } finally {
      conexion.disconnect()
    }
  }
}

/**
 * Where a tapped MESSAGE notice leads (agentes 25/10/2026): the chat, plus the
 * message, its thread and its space when the push said so. Strings, empty when
 * missing: JS validates them (`destinoDeAviso`), never this layer.
 */
data class DestinoDeAviso(
  val chatId: String,
  val seq: String = "",
  val hiloDe: String = "",
  val workspaceId: String = ""
) {
  fun extras(): Map<String, String> = mapOf("seq" to seq, "hiloDe" to hiloDe, "workspaceId" to workspaceId)
  fun asMap(): Map<String, String> = mapOf("chatId" to chatId) + extras()
}

/** Lo que se tocó en la notificación, de la parte nativa a JS. */
object Puente {
  private const val VIGENCIA_MS = 40_000L

  /** (chatId, accion, extras): the extras are empty unless a message notice carried a destination. */
  @Volatile var oyente: ((String, String, Map<String, String>) -> Unit)? = null
  @Volatile private var pendiente: Triple<String, String, Long>? = null

  /** Se guarda SIEMPRE: JS puede no estar escuchando todavía (arranque en frío). */
  fun emitir(chatId: String, accion: String) {
    pendiente = Triple(chatId, accion, System.currentTimeMillis())
    oyente?.invoke(chatId, accion, emptyMap())
  }

  /**
   * Un aviso de MENSAJE tocado: va en su propio lugar. La llamada se lleva su
   * pendiente al arrancar; si compartieran, el chat a abrir se perdería ahí.
   */
  @Volatile private var chatPendiente: Pair<DestinoDeAviso, Long>? = null

  fun emitirChat(destino: DestinoDeAviso) {
    chatPendiente = Pair(destino, System.currentTimeMillis())
    oyente?.invoke(destino.chatId, "chat", destino.extras())
  }

  /** The chat alone: what JS builds before the destination existed read. */
  fun tomarChatPendiente(): String? = tomarAvisoPendiente()?.chatId

  /** The tapped notice's whole destination (space, thread, message); taken once. */
  fun tomarAvisoPendiente(): DestinoDeAviso? {
    val actual = chatPendiente ?: return null
    chatPendiente = null
    return if (System.currentTimeMillis() - actual.second <= VIGENCIA_MS) actual.first else null
  }

  /** A reminder's full screen opened the app (pending 63): kept until JS takes it. */
  @Volatile private var reminderPending: Pair<ReminderAlarmData, Long>? = null

  fun emitReminder(alarm: ReminderAlarmData) {
    reminderPending = Pair(alarm, System.currentTimeMillis())
    oyente?.invoke(alarm.id, "recordatorio", emptyMap())
  }

  fun takeReminder(): ReminderAlarmData? {
    val current = reminderPending ?: return null
    reminderPending = null
    return if (System.currentTimeMillis() - current.second <= VIGENCIA_MS) current.first else null
  }

  fun tomarPendiente(): Pair<String, String>? {
    val actual = pendiente ?: return null
    pendiente = null
    return if (System.currentTimeMillis() - actual.third <= VIGENCIA_MS) Pair(actual.first, actual.second) else null
  }
}

/** El tono de llamada con la app adelante: el del teléfono, repitiéndose. */
object Tono {
  private var actual: Ringtone? = null

  fun iniciar(contexto: Context) {
    detener()
    val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE) ?: return
    val tono = RingtoneManager.getRingtone(contexto, uri) ?: return
    // Uso «tono de llamada»: respeta el modo silencio y el volumen de timbre.
    tono.audioAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) tono.isLooping = true
    tono.play()
    actual = tono
  }

  fun detener() {
    actual?.stop()
    actual = null
  }
}

/**
 * La URL del server, para rechazar con la app cerrada. La pone JS al
 * arrancar (`configurar`): `EXPO_PUBLIC_API_URL` solo existe del lado JS.
 */
object Preferencias {
  private const val ARCHIVO = "llamada-entrante"
  private const val SERVIDOR = "servidor"

  fun guardarServidor(contexto: Context, servidor: String) {
    contexto.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE).edit().putString(SERVIDOR, servidor).apply()
  }

  fun servidor(contexto: Context): String? =
    contexto.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE).getString(SERVIDOR, null)
}
