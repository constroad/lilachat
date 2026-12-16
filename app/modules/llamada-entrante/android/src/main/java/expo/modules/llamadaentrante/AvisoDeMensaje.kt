package expo.modules.llamadaentrante

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import java.util.UUID
import kotlin.concurrent.thread
import org.json.JSONArray
import org.json.JSONObject

/** Lo que trae el push solo-datos de un mensaje (`pushService.notifyOffline`). */
data class MensajeRecibido(
  val chatId: String,
  val seq: Int,
  val autor: String,
  /** El teléfono de quien escribe, para buscarlo en la agenda (FL11). */
  val telefono: String,
  /** El nombre del grupo; vacío en un 1:1. */
  val chat: String,
  val cuerpo: String,
  /** Chat silenciado: se acusa la entrega pero no se dibuja ni suena. */
  val silencioso: Boolean,
  /** Token corto para confirmar la entrega sin el JWT. */
  val entrega: String?,
  /** Token para «Responder» y «Marcar como leído» (FL11); vacío en un chat secreto. */
  val respuesta: String? = null,
  /** The sticker, photo, GIF or wink thumbnail (pending 57); empty without one. */
  val image: String = "",
  /** The author's and the group's photos (pending 68); empty without one. */
  val photo: String = "",
  val chatPhoto: String = "",
  /** The space of the chat and the thread the message belongs to (agentes 25/10/2026); empty when the push has none. */
  val workspaceId: String = "",
  val hiloDe: String = "",
  /** How FCM delivered it, «delivered/original» priority (José 15/12); sent back with the ack. */
  val fcm: String = ""
) {
  companion object {
    fun desdePush(data: Map<String, String>): MensajeRecibido? {
      val chatId = data["chatId"] ?: return null
      return MensajeRecibido(
        chatId = chatId,
        seq = data["seq"]?.toIntOrNull() ?: 0,
        autor = data["autor"]?.takeIf { it.isNotBlank() } ?: "Obrix",
        telefono = data["telefono"] ?: "",
        chat = data["chat"] ?: "",
        cuerpo = data["cuerpo"] ?: "",
        silencioso = data["silencioso"] == "1",
        entrega = data["entrega"]?.takeIf { it.isNotBlank() },
        respuesta = data["respuesta"]?.takeIf { it.isNotBlank() },
        image = data["imagen"] ?: "",
        photo = data["foto"] ?: "",
        chatPhoto = data["fotoChat"] ?: "",
        workspaceId = data["workspaceId"] ?: "",
        hiloDe = data["hiloDe"] ?: ""
      )
    }
  }
}

/**
 * El aviso de un mensaje con la app cerrada (FL8.2), y el doble check.
 *
 * Antes lo dibujaba Android solo (notificación común) sin ejecutar nada de la
 * app, y por eso el server nunca se enteraba de la entrega: el otro veía un
 * solo check aunque el mensaje ya estuviera en el teléfono. Ahora llega
 * solo-datos: se confirma la entrega por HTTP con el token del push y se
 * dibuja como WhatsApp, una notificación por chat con sus últimos mensajes.
 */
object AvisoDeMensaje {
  /** El MISMO canal que crea la app (`CANAL_MENSAJES`): si no existe aún, igual. */
  const val CANAL = "mensajes-v2"
  const val EXTRA_CHAT_MENSAJE = "lilachat.mensaje.chatId"
  const val EXTRA_SEQ = "lilachat.mensaje.seq"
  const val EXTRA_HILO = "lilachat.mensaje.hiloDe"
  const val EXTRA_ESPACIO = "lilachat.mensaje.workspaceId"
  const val EXTRA_RESPUESTA = "lilachat.mensaje.respuesta"
  const val ACCION_RESPONDER = "lilachat.mensaje.RESPONDER"
  const val ACCION_LEIDO = "lilachat.mensaje.LEIDO"
  const val CLAVE_TEXTO = "lilachat.mensaje.texto"
  private const val ARCHIVO = "avisos-de-mensajes"
  /** Cuántos mensajes muestra el aviso de un chat, como WhatsApp. */
  private const val MAXIMO_DE_LINEAS = 7
  /** How long the images may take after the push arrived; past it the notice keeps its text only. */
  private const val MEDIA_BUDGET_MS = 8_000L

  fun idDe(chatId: String): Int = 0x2B00 xor chatId.hashCode()

  /** All chats' notices go in one bundle, like WhatsApp (José, 21/10), under a summary. */
  private const val GROUP = "lilachat.mensajes"
  private const val SUMMARY_ID = 0x2AFF

  /**
   * A message arriving with the app in front, like WhatsApp: only its sound, or
   * a buzz in vibrate mode, and nothing in the tray (José, 21/10: the tray
   * filled with notices without «Responder»). The tray keeps the push's notices,
   * which have it and are bundled.
   */
  fun playInAppAlert(context: Context) {
    val audio = context.getSystemService(AudioManager::class.java) ?: return
    when (audio.ringerMode) {
      AudioManager.RINGER_MODE_NORMAL -> RingtoneManager.getRingtone(context, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))?.play()
      AudioManager.RINGER_MODE_VIBRATE -> buzz(context)
      else -> Unit
    }
  }

  private fun buzz(context: Context) {
    val vibrator = if (Build.VERSION.SDK_INT >= 31) context.getSystemService(VibratorManager::class.java)?.defaultVibrator else @Suppress("DEPRECATION") context.getSystemService(Vibrator::class.java)
    vibrator?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 250, 250, 250), -1))
  }

  /**
   * Runs on the FCM service's worker thread, which Android gives some 10–20 s.
   * José 16/11: two photos in #planta never showed. The notice waited for four
   * network calls (delivery POST, thumbnail, author and chat photos, up to 8 s
   * each) and, on slow data, the process died before `notify`. Now the text
   * notice goes first, without network; then the delivery ack; then, within a
   * budget, the images, re-drawn on the SAME notice without sounding again.
   */
  fun recibir(contexto: Context, mensaje: MensajeRecibido, appAdelante: Boolean) {
    val started = System.currentTimeMillis()
    // With the app in front the app shows the message (it came by the socket).
    val drawn = if (mensaje.silencioso || appAdelante) null else drawText(contexto, mensaje)
    mensaje.entrega?.let { token -> acknowledge(contexto, token, mensaje.fcm) }
    if (drawn != null && hasMedia(drawn.mensaje)) drawWithMedia(contexto, drawn, started)
  }

  private data class Drawn(val mensaje: MensajeRecibido, val lineas: List<Linea>)

  private fun acknowledge(contexto: Context, token: String, fcm: String) {
    val servidor = Preferencias.servidor(contexto) ?: return
    try {
      Http.postearToken("${servidor.trimEnd('/')}/api/push/entregado", token, fcm)
    } catch (_: Exception) {
      // Without network the ack does not arrive: the app sends it when it syncs.
    }
  }

  private fun hasMedia(mensaje: MensajeRecibido) = mensaje.image.isNotBlank() || mensaje.photo.isNotBlank() || mensaje.chatPhoto.isNotBlank()

  /** The notice with its text only: no network, so it always shows. */
  private fun drawText(contexto: Context, recibido: MensajeRecibido): Drawn? {
    crearCanal(contexto)
    // The contact's name wins, as in the app (FL11).
    val mensaje = recibido.copy(autor = Agenda.nombre(contexto, recibido.telefono) ?: recibido.autor)
    val lineas = sumarLinea(contexto, mensaje) ?: return null
    post(contexto, mensaje, lineas, Media.NONE, alertOnce = false)
    return Drawn(mensaje, lineas)
  }

  /** The same notice again with the thumbnail and the photos, silent; whatever is not in by the budget stays out. */
  private fun drawWithMedia(contexto: Context, drawn: Drawn, started: Long) {
    val inTime = { System.currentTimeMillis() - started < MEDIA_BUDGET_MS }
    val icons = HashMap<String, IconCompat?>()
    val iconOf = { url: String -> if (url.isBlank() || !inTime()) null else icons.getOrPut(url) { NoticeThumbnail.load(url)?.let { IconCompat.createWithBitmap(NoticeThumbnail.circle(it)) } } }
    val thumbnail = drawn.mensaje.image.takeIf { it.isNotBlank() && inTime() }?.let { NoticeThumbnail.load(it) }
    val imageUri = thumbnail?.let { NoticeThumbnail.share(contexto, it, "${drawn.mensaje.chatId}-${drawn.mensaje.seq}") }
    val media = Media(imageUri, iconOf)
    // Pre-load what fits, so the re-draw itself does no network past the budget.
    drawn.lineas.forEach { iconOf(it.photo) }
    iconOf(drawn.mensaje.chatPhoto.ifBlank { drawn.mensaje.photo })
    if (stillShowing(contexto, drawn)) post(contexto, drawn.mensaje, drawn.lineas, media, alertOnce = true)
  }

  /** Not if the chat was opened or the notice swiped meanwhile, nor over a newer message's notice. */
  private fun stillShowing(contexto: Context, drawn: Drawn): Boolean {
    val manager = contexto.getSystemService(NotificationManager::class.java) ?: return false
    if (manager.activeNotifications.none { it.id == idDe(drawn.mensaje.chatId) }) return false
    val stored = leerLineas(contexto.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE).getString(drawn.mensaje.chatId, null))
    return stored.lastOrNull()?.seq == drawn.mensaje.seq
  }

  private class Media(val imageUri: android.net.Uri?, val iconOf: (String) -> IconCompat?) {
    companion object {
      val NONE = Media(null) { null }
    }
  }

  private fun post(contexto: Context, mensaje: MensajeRecibido, lineas: List<Linea>, media: Media, alertOnce: Boolean) {
    val yo = Person.Builder().setName("Tú").build()
    val estilo = NotificationCompat.MessagingStyle(yo)
    if (mensaje.chat.isNotBlank()) {
      estilo.conversationTitle = mensaje.chat
      estilo.isGroupConversation = true
    }
    // Pending 57/68: the image inside the newest message, and each line with its author's photo.
    lineas.forEachIndexed { index, linea ->
      val author = Person.Builder().setName(linea.autor).apply { media.iconOf(linea.photo)?.let { setIcon(it) } }.build()
      val message = NotificationCompat.MessagingStyle.Message(linea.cuerpo, linea.at, author)
      if (index == lineas.lastIndex && media.imageUri != null) message.setData("image/png", media.imageUri)
      estilo.addMessage(message)
    }
    val aviso = NotificationCompat.Builder(contexto, CANAL)
      .setSmallIcon(AvisoDeLlamada.iconoChico(contexto))
      .apply { AvisoDeLlamada.brandColor(contexto)?.let { setColor(it) } }
      .apply { publishConversation(contexto, mensaje, media.iconOf(mensaje.chatPhoto.ifBlank { mensaje.photo }))?.let { setShortcutId(it) } }
      .setContentTitle(mensaje.chat.ifBlank { mensaje.autor })
      .setContentText(mensaje.cuerpo)
      .setStyle(estilo)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setAutoCancel(true)
      .setOnlyAlertOnce(alertOnce)
      .setNumber(lineas.size)
      .setContentIntent(abrirChat(contexto, mensaje.chatId, destinoDe(mensaje)))
      .setGroup(GROUP)
      // «Responder» y «Marcar como leído», como WhatsApp (FL11). Sin token
      // (server viejo o chat secreto) no se ofrecen.
      .apply { mensaje.respuesta?.let { token -> acciones(contexto, mensaje.chatId, token).forEach { addAction(it) } } }
      .build()
    try {
      NotificationManagerCompat.from(contexto).notify(idDe(mensaje.chatId), aviso)
      updateSummary(contexto, posted = idDe(mensaje.chatId) to aviso)
    } catch (_: SecurityException) {
      // Sin permiso de notificaciones: el mensaje igual está, se ve al abrir.
    }
  }

  /**
   * The bundle's summary: «5 mensajes de 3 chats» with a line per chat. Android
   * shows it only with two chats or more; with none left it goes away. It never
   * sounds (each chat's notice already did).
   *
   * José 15/12: a 1:21 p. m. message showed up at 2:24 as «1 mensaje de 1 chat».
   * `NotificationManager.notify` and `cancel` only QUEUE the change, so
   * `activeNotifications` read right after still lists the chat just cancelled
   * (and may miss the one just posted): the summary was rebuilt around the read
   * chat and stayed alone on screen, stamped with the time of the cancel. Now
   * the caller says what it just cancelled or posted, and the summary carries
   * the time of its newest message, never the time it was rebuilt.
   */
  private fun updateSummary(context: Context, gone: Int? = null, posted: Pair<Int, android.app.Notification>? = null) {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    val active = manager.activeNotifications
      .filter { it.notification.group == GROUP && it.id != SUMMARY_ID && it.id != gone && it.id != posted?.first }
      .map { it.notification }
    val chats = active + listOfNotNull(posted?.second)
    if (chats.isEmpty()) {
      manager.cancel(SUMMARY_ID)
      return
    }
    val messages = chats.sumOf { it.number.coerceAtLeast(1) }
    val text = "${plural(messages, "mensaje", "mensajes")} de ${plural(chats.size, "chat", "chats")}"
    val inbox = NotificationCompat.InboxStyle().setSummaryText(text)
    for (chat in chats) {
      val extras = chat.extras
      inbox.addLine("${extras.getCharSequence(NotificationCompat.EXTRA_TITLE) ?: ""}: ${extras.getCharSequence(NotificationCompat.EXTRA_TEXT) ?: ""}")
    }
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
      PendingIntent.getActivity(context, SUMMARY_ID, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val summary = NotificationCompat.Builder(context, CANAL)
      .setSmallIcon(AvisoDeLlamada.iconoChico(context))
      .apply { AvisoDeLlamada.brandColor(context)?.let { setColor(it) } }
      .setContentTitle("Obrix")
      .setContentText(text)
      .setStyle(inbox)
      .setGroup(GROUP)
      .setGroupSummary(true)
      .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
      // The time of its newest message, not of the rebuild; never a second alert.
      .setWhen(chats.maxOf { it.`when` })
      .setShowWhen(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setAutoCancel(true)
      .setContentIntent(open)
      .build()
    try {
      NotificationManagerCompat.from(context).notify(SUMMARY_ID, summary)
    } catch (_: SecurityException) {
      // Without permission there is nothing to show.
    }
  }

  private fun plural(count: Int, one: String, many: String) = if (count == 1) "1 $one" else "$count $many"

  private fun acciones(contexto: Context, chatId: String, token: String): List<NotificationCompat.Action> {
    fun intento(accion: String) = Intent(contexto, ReceptorDeMensaje::class.java)
      .setAction(accion)
      .putExtra(EXTRA_CHAT_MENSAJE, chatId)
      .putExtra(EXTRA_RESPUESTA, token)
    // La respuesta en línea necesita un PendingIntent MUTABLE: el sistema le suma el texto.
    val responder = PendingIntent.getBroadcast(
      contexto, idDe(chatId) + 1, intento(ACCION_RESPONDER),
      PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
    )
    val leido = PendingIntent.getBroadcast(
      contexto, idDe(chatId) + 2, intento(ACCION_LEIDO),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    return listOf(
      NotificationCompat.Action.Builder(0, "Responder", responder)
        .addRemoteInput(RemoteInput.Builder(CLAVE_TEXTO).setLabel("Escribe un mensaje").build())
        .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY)
        .setShowsUserInterface(false)
        .build(),
      NotificationCompat.Action.Builder(0, "Marcar como leído", leido)
        .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ)
        .setShowsUserInterface(false)
        .build()
    )
  }

  /**
   * La respuesta no salió: el aviso se cambia por uno que lo dice (si no, Android
   * deja la ruedita de «enviando» para siempre) y abre el chat para reintentar.
   */
  fun avisarFallo(contexto: Context, chatId: String) {
    crearCanal(contexto)
    val aviso = NotificationCompat.Builder(contexto, CANAL)
      .setSmallIcon(AvisoDeLlamada.iconoChico(contexto))
      .apply { AvisoDeLlamada.brandColor(contexto)?.let { setColor(it) } }
      .setContentTitle("No se envió tu respuesta")
      .setContentText("Toca para abrir el chat y reintentar")
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setOnlyAlertOnce(true)
      .setAutoCancel(true)
      .setContentIntent(abrirChat(contexto, chatId))
      .build()
    try {
      NotificationManagerCompat.from(contexto).notify(idDe(chatId), aviso)
    } catch (_: SecurityException) {
      // Sin permiso de notificaciones no hay a quién decírselo.
    }
  }

  /** Al abrir el chat en la app: se va su aviso y se olvidan sus líneas. */
  fun limpiar(contexto: Context, chatId: String) {
    NotificationManagerCompat.from(contexto).cancel(idDe(chatId))
    contexto.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE).edit().remove(chatId).apply()
    updateSummary(contexto, gone = idDe(chatId))
  }

  /**
   * The chat was read up to `seq` elsewhere (the web, another phone), with this
   * app maybe closed (José 15/12: the launcher said 25 unread that were not).
   * Everything read: its notice goes. Something newer still unread: the notice
   * stays, but the read lines are forgotten, so the next push does not count
   * them again.
   */
  fun readElsewhere(contexto: Context, chatId: String, seq: Int) {
    val preferencias = contexto.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)
    val left = leerLineas(preferencias.getString(chatId, null)).filter { it.seq > seq }
    if (left.isEmpty()) return limpiar(contexto, chatId)
    val json = JSONArray()
    for (linea in left) {
      json.put(JSONObject().put("seq", linea.seq).put("autor", linea.autor).put("cuerpo", linea.cuerpo).put("at", linea.at).put("foto", linea.photo))
    }
    preferencias.edit().putString(chatId, json.toString()).apply()
  }

  /**
   * The chat as a conversation shortcut (pending 68): Android draws its photo in
   * the shade with the app's icon on it, like WhatsApp. Without a photo, the
   * notice still goes (the shortcut keeps the app's icon).
   */
  private fun publishConversation(context: Context, message: MensajeRecibido, icon: IconCompat?): String? = try {
    val open = (context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent())
      .setAction(Intent.ACTION_VIEW)
      .putExtra(EXTRA_CHAT_MENSAJE, message.chatId)
    val shortcut = ShortcutInfoCompat.Builder(context, "chat-${message.chatId}")
      .setShortLabel(message.chat.ifBlank { message.autor })
      .setLongLived(true)
      .setIntent(open)
      .apply { if (icon != null) setIcon(icon) }
      .build()
    ShortcutManagerCompat.pushDynamicShortcut(context, shortcut)
    shortcut.id
  } catch (_: Exception) {
    null
  }

  private data class Linea(val seq: Int, val autor: String, val cuerpo: String, val at: Long, val photo: String = "")

  /** Suma el mensaje a las líneas del chat; null si ya estaba (push repetido). */
  private fun sumarLinea(contexto: Context, mensaje: MensajeRecibido): List<Linea>? {
    val preferencias = contexto.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)
    val guardadas = leerLineas(preferencias.getString(mensaje.chatId, null))
    if (mensaje.seq > 0 && guardadas.any { it.seq == mensaje.seq }) return null
    val todas = (guardadas + Linea(mensaje.seq, mensaje.autor, mensaje.cuerpo, System.currentTimeMillis(), mensaje.photo))
      .takeLast(MAXIMO_DE_LINEAS)
    val json = JSONArray()
    for (linea in todas) {
      json.put(JSONObject().put("seq", linea.seq).put("autor", linea.autor).put("cuerpo", linea.cuerpo).put("at", linea.at).put("foto", linea.photo))
    }
    preferencias.edit().putString(mensaje.chatId, json.toString()).apply()
    return todas
  }

  private fun leerLineas(crudo: String?): List<Linea> {
    if (crudo.isNullOrEmpty()) return emptyList()
    return try {
      val json = JSONArray(crudo)
      (0 until json.length()).map { indice ->
        val linea = json.getJSONObject(indice)
        Linea(linea.optInt("seq"), linea.optString("autor"), linea.optString("cuerpo"), linea.optLong("at"), linea.optString("foto"))
      }
    } catch (_: Exception) {
      emptyList()
    }
  }

  /** The newest message's destination: tapping a chat's notice jumps to it (UPDATE_CURRENT keeps the latest). */
  private fun destinoDe(mensaje: MensajeRecibido) = DestinoDeAviso(
    chatId = mensaje.chatId,
    seq = if (mensaje.seq > 0) mensaje.seq.toString() else "",
    hiloDe = mensaje.hiloDe,
    workspaceId = mensaje.workspaceId
  )

  private fun abrirChat(contexto: Context, chatId: String, destino: DestinoDeAviso? = null): PendingIntent {
    val intent = (contexto.packageManager.getLaunchIntentForPackage(contexto.packageName) ?: Intent())
      .putExtra(EXTRA_CHAT_MENSAJE, chatId)
      .apply {
        if (destino != null) {
          putExtra(EXTRA_SEQ, destino.seq)
          putExtra(EXTRA_HILO, destino.hiloDe)
          putExtra(EXTRA_ESPACIO, destino.workspaceId)
        }
      }
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(
      contexto,
      idDe(chatId),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  /** Igual que el de la app: tono de notificación del teléfono, vibración corta. */
  private fun crearCanal(contexto: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val gestor = contexto.getSystemService(NotificationManager::class.java) ?: return
    if (gestor.getNotificationChannel(CANAL) != null) return
    val canal = NotificationChannel(CANAL, "Mensajes", NotificationManager.IMPORTANCE_HIGH).apply {
      enableVibration(true)
      vibrationPattern = longArrayOf(0, 250, 250, 250)
      lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
    }
    gestor.createNotificationChannel(canal)
  }
}

/**
 * «Responder» y «Marcar como leído» del aviso (FL11), con la app cerrada: lo
 * manda por HTTP con el token del push. Salió bien: el aviso del chat se va,
 * como en WhatsApp al responder. Falló: se dice en el aviso.
 */
class ReceptorDeMensaje : BroadcastReceiver() {
  override fun onReceive(contexto: Context, intent: Intent) {
    val chatId = intent.getStringExtra(AvisoDeMensaje.EXTRA_CHAT_MENSAJE) ?: return
    val token = intent.getStringExtra(AvisoDeMensaje.EXTRA_RESPUESTA) ?: return
    val servidor = Preferencias.servidor(contexto)?.trimEnd('/') ?: return
    val cuerpo = when (intent.action) {
      AvisoDeMensaje.ACCION_RESPONDER -> {
        val texto = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(AvisoDeMensaje.CLAVE_TEXTO)?.toString()?.trim()
        if (texto.isNullOrEmpty()) return
        // La clave del cliente hace idempotente el reintento: el server no la duplica.
        Pair("$servidor/api/push/responder", JSONObject().put("token", token).put("texto", texto).put("clientKey", "aviso-${UUID.randomUUID()}"))
      }
      AvisoDeMensaje.ACCION_LEIDO -> Pair("$servidor/api/push/leido", JSONObject().put("token", token))
      else -> return
    }
    val pendiente = goAsync()
    thread {
      try {
        val codigo = try { Http.postearJson(cuerpo.first, cuerpo.second) } catch (_: Exception) { 0 }
        if (codigo in 200..299) AvisoDeMensaje.limpiar(contexto, chatId)
        else if (intent.action == AvisoDeMensaje.ACCION_RESPONDER) AvisoDeMensaje.avisarFallo(contexto, chatId)
      } finally {
        pendiente.finish()
      }
    }
  }
}
