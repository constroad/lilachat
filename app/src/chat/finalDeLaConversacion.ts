/** Cuánto (en dp) cuenta como «estar abajo» en la conversación. */
export const MARGEN_DEL_FINAL = 160;

export type MedidasDeScroll = { offset: number; alto: number; contenido: number };

/**
 * Si la conversación está PEGADA a su final, como en WhatsApp: abre abajo y
 * se queda abajo hasta que la PERSONA la arrastra hacia arriba.
 *
 * - El alto del contenido que manda es el último que midió la lista
 *   (`onContentSizeChange`), no el que trae el evento de scroll. Al reabrir un
 *   chat (emulador, 18/10) el último evento llegaba DESPUÉS de la medición, con
 *   el alto estimado viejo, y el botón «bajar» aparecía estando abajo.
 * - Solo un arrastre despega (19/10). Los eventos de scroll que produce la
 *   propia lista al acomodarse traían posiciones viejas (8 dp con 916 de
 *   contenido): leídos como «lejos», nadie seguía al final y el chat abría con
 *   las tarjetas con imagen a medio ver, una de cada tres veces.
 */
export class PosicionEnLaLista {
  private offset = 0;
  private alto = 0;
  private contenidoMedido: number | null = null;
  private pegado = true;
  private tocando = false;
  /** The last drag's fling may still come: without it, a momentum event is the app's own animated scroll (16/12). */
  private flingIsMine = false;
  /** The program placed it away (the unread divider): only a finger, «bajar» or sending sticks it again (22/10). */
  private soltada = false;

  /** Whether it still follows the end (the «bajar» arrow is `awayFromEnd`'s answer). */
  alScrollear(medidas: MedidasDeScroll): boolean {
    this.offset = medidas.offset;
    this.alto = medidas.alto;
    const cerca = this.cerca(this.contenidoMedido ?? medidas.contenido);
    // A scroll not made by the finger can STICK (it reached the bottom), never unstick;
    // unless the program placed it away (22/10): then only the finger sticks it again.
    if (this.tocando || (cerca && !this.soltada)) this.pegado = cerca;
    return this.pegado;
  }

  /** The finger starts moving the list. */
  alEmpezarArrastre(): void {
    this.tocando = true;
    this.flingIsMine = true;
    this.soltada = false;
  }

  /** Momentum begins: the fling of the drag that just ended, or an animated scroll of the app, which is no finger. */
  startFling(): void {
    if (this.flingIsMine) this.tocando = true;
  }

  /** Momentum ends. The app's own scroll can stick the list (it reached the end), never let it go. */
  endFling(measures: MedidasDeScroll): boolean {
    const following = this.pegado;
    const near = this.alTerminarArrastre(measures);
    if (near) this.soltada = false;
    if (!this.flingIsMine) this.pegado = following || near;
    this.flingIsMine = false;
    return this.pegado;
  }

  /** Terminó el arrastre o el envión: donde quedó decide si sigue pegada. */
  alTerminarArrastre(medidas: MedidasDeScroll): boolean {
    this.tocando = false;
    this.offset = medidas.offset;
    this.alto = medidas.alto;
    this.pegado = this.cerca(this.contenidoMedido ?? medidas.contenido);
    return this.pegado;
  }

  /**
   * `seguir` si está pegada y lo de abajo creció (hay que bajar: el autoscroll
   * de la lista no sigue a una FILA que crece, como la tarjeta que carga su
   * imagen); `cerca` si el nuevo tamaño la deja abajo; `undefined` si no hay
   * nada que decir. Nunca dice «lejos»: haría parpadear el botón.
   */
  alCambiarTamaño(contenido: number): 'cerca' | 'seguir' | undefined {
    const anterior = this.contenidoMedido;
    this.contenidoMedido = contenido;
    if (anterior === null) return undefined;
    if (this.pegado && !this.tocando && contenido > anterior) {
      this.flingIsMine = false;
      return 'seguir';
    }
    if (!this.soltada && this.alto > 0 && this.cerca(contenido)) {
      this.pegado = true;
      return 'cerca';
    }
    return undefined;
  }

  /** The program placed the list away from the end (the unread divider, a searched message): stop following it. */
  releaseFromEnd(): void {
    this.pegado = false;
    this.soltada = true;
  }

  followsEnd(): boolean {
    return this.pegado;
  }

  /** The opening is over: placed at a divider with nothing below it, the list is at its end and follows it. */
  settle(): void {
    // Let go by the program and not measured yet (no scroll event came): «not away» there is only «unknown». Sticking
    // made the first picture that loaded seconds later take the list from the divider to the end (José 18/12, #planta).
    if (this.soltada && this.alto === 0) return;
    if (!this.awayFromEnd()) this.stickToEnd();
  }

  /** «Bajar» or something of mine sent: back to the end, and following it again. */
  stickToEnd(): void {
    this.pegado = true;
    this.soltada = false;
    this.tocando = false;
    this.flingIsMine = false;
  }

  /**
   * Whether the person has something further down to go to: the «bajar» arrow.
   * Not the same as «does not follow the end» (José, 16/12): opened at a
   * divider that fits on the last screen, the list is let go AND at the end,
   * and the arrow stayed over the last message's time.
   */
  awayFromEnd(): boolean {
    if (this.pegado || this.alto === 0) return false;
    return !this.cerca(this.contenidoMedido ?? this.offset + this.alto);
  }

  private cerca(contenido: number): boolean {
    return contenido - (this.offset + this.alto) < MARGEN_DEL_FINAL;
  }
}
