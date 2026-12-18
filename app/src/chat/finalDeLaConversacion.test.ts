import { describe, expect, it } from 'vitest';
import { PosicionEnLaLista } from './finalDeLaConversacion';

/** Alto de la lista en el emulador (dp), con el pie y la cabecera. */
const ALTO = 643;

/** Arrastrar con el dedo hasta `offset` y soltar. */
function arrastrarHasta(posicion: PosicionEnLaLista, offset: number, contenido: number): boolean {
  posicion.alEmpezarArrastre();
  posicion.alScrollear({ offset, alto: ALTO, contenido });
  return posicion.alTerminarArrastre({ offset, alto: ALTO, contenido });
}

describe('PosicionEnLaLista', () => {
  it('abajo de todo está pegada al final', () => {
    // Arrange
    const posicion = new PosicionEnLaLista();
    // Act
    const pegada = posicion.alScrollear({ offset: 7195, alto: ALTO, contenido: 7838 });
    // Assert
    expect(pegada).toBe(true);
  });

  it('arrastrar hacia arriba la despega', () => {
    const posicion = new PosicionEnLaLista();
    expect(arrastrarHasta(posicion, 2000, 7838)).toBe(false);
  });

  it('volver abajo con el dedo la pega otra vez', () => {
    const posicion = new PosicionEnLaLista();
    arrastrarHasta(posicion, 2000, 7838);

    expect(arrastrarHasta(posicion, 7195, 7838)).toBe(true);
  });

  it('un scroll que NO es del dedo nunca la despega (emulador, 19/10)', () => {
    // La lista, al acomodarse, mandó «8 dp» con 916 de contenido: leído como
    // lejos, nadie seguía al final y el chat abría a medio camino.
    const posicion = new PosicionEnLaLista();
    posicion.alCambiarTamaño(651);
    posicion.alCambiarTamaño(916);

    expect(posicion.alScrollear({ offset: 8, alto: ALTO, contenido: 651 })).toBe(true);
  });

  it('un evento de scroll atrasado no manda sobre el tamaño medido (emulador, 18/10)', () => {
    // Al reabrir el chat: el estimado era 9032, el medido 7838, y el último
    // evento llegó DESPUÉS con el 9032 viejo.
    const posicion = new PosicionEnLaLista();
    posicion.alCambiarTamaño(9032);
    posicion.alCambiarTamaño(7838);

    expect(arrastrarHasta(posicion, 7187, 9032)).toBe(true);
  });

  it('la primera medición no opina', () => {
    const posicion = new PosicionEnLaLista();
    expect(posicion.alCambiarTamaño(7838)).toBeUndefined();
  });

  it('pegada, si lo de abajo crece, pide seguir: también antes del primer scroll', () => {
    // La tarjeta de un recordatorio con imagen crece ~300 dp al cargar.
    const posicion = new PosicionEnLaLista();
    posicion.alCambiarTamaño(5000);

    expect(posicion.alCambiarTamaño(5700)).toBe('seguir');
  });

  it('leyendo arriba, crecer no mueve nada', () => {
    const posicion = new PosicionEnLaLista();
    posicion.alCambiarTamaño(7838);
    arrastrarHasta(posicion, 2000, 7838);

    expect(posicion.alCambiarTamaño(8200)).toBeUndefined();
  });

  it('con el dedo encima no se la arrastra al final', () => {
    const posicion = new PosicionEnLaLista();
    posicion.alCambiarTamaño(7838);
    posicion.alEmpezarArrastre();

    expect(posicion.alCambiarTamaño(8200)).toBeUndefined();
  });

  it('achicarse hasta quedar abajo la vuelve a pegar', () => {
    const posicion = new PosicionEnLaLista();
    posicion.alCambiarTamaño(9032);
    arrastrarHasta(posicion, 7187, 9032);

    expect(posicion.alCambiarTamaño(7838)).toBe('cerca');
  });

  it('justo en el margen de 160 dp ya cuenta como lejos', () => {
    const posicion = new PosicionEnLaLista();
    expect(arrastrarHasta(posicion, 7838 - ALTO - 160, 7838)).toBe(false);
    expect(arrastrarHasta(posicion, 7838 - ALTO - 159, 7838)).toBe(true);
  });
});

/**
 * Opening at the unread divider (José, 20/10: the chat showed the divider and
 * then jumped to the end): that placement is the program's, not the finger's,
 * so it has to unstick the list or a card that grows below drags it down.
 */
describe('PosicionEnLaLista.releaseFromEnd', () => {
  it('opened at the divider, a row that grows below does not pull the list to the end', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(3000);
    position.alScrollear({ offset: 1200, alto: ALTO, contenido: 3000 });
    position.releaseFromEnd();
    expect(position.alCambiarTamaño(3200)).toBeUndefined();
  });

  it('the list settling after that placement reports «near the end» without a finger (22/10, 25 unread): it does not stick again', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(3000);
    position.releaseFromEnd();
    // startRenderingFromBottom: the list's own events say it is at the bottom while it settles.
    expect(position.alScrollear({ offset: 3000 - ALTO, alto: ALTO, contenido: 3000 })).toBe(false);
    expect(position.alCambiarTamaño(3100)).toBeUndefined();
  });

  it('«bajar» or sending something sticks it to the end again', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(3000);
    position.releaseFromEnd();
    position.stickToEnd();
    expect(position.alCambiarTamaño(3200)).toBe('seguir');
  });

  it('if the person later reaches the end, it sticks again', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(3000);
    position.releaseFromEnd();
    expect(arrastrarHasta(position, 3000 - ALTO, 3000)).toBe(true);
    expect(position.alCambiarTamaño(3200)).toBe('seguir');
  });
});

/**
 * The «bajar» arrow over the last message's time (José, 16/12): the chat opened
 * at the unread divider, the divider fit on the last screen, and the arrow
 * stayed although the list was already at the end. What the list FOLLOWS and
 * what the person SEES are two questions: the arrow answers the second.
 */
describe('PosicionEnLaLista.awayFromEnd', () => {
  it('opened at a divider that fits on the last screen: at the end, no arrow', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(3000);
    position.releaseFromEnd();
    position.alScrollear({ offset: 3000 - ALTO, alto: ALTO, contenido: 3000 });
    expect(position.awayFromEnd()).toBe(false);
  });

  it('opened at a divider further up: the arrow shows', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(3000);
    position.releaseFromEnd();
    position.alScrollear({ offset: 1200, alto: ALTO, contenido: 3000 });
    expect(position.awayFromEnd()).toBe(true);
  });

  it('a chat shorter than the screen never has it, and neither does a list that has not been measured', () => {
    const position = new PosicionEnLaLista();
    position.releaseFromEnd();
    expect(position.awayFromEnd()).toBe(false);
    position.alCambiarTamaño(300);
    position.alScrollear({ offset: 0, alto: ALTO, contenido: 300 });
    expect(position.awayFromEnd()).toBe(false);
  });

  it('a card that grows or shrinks without a scroll event is told by its size', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(3000);
    position.releaseFromEnd();
    position.alScrollear({ offset: 3000 - ALTO, alto: ALTO, contenido: 3000 });
    position.alCambiarTamaño(3400);
    expect(position.awayFromEnd()).toBe(true);
    position.alCambiarTamaño(3000);
    expect(position.awayFromEnd()).toBe(false);
  });

  it('following the end, the list\'s own late events do not bring it up (emulator, 19/10)', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(916);
    position.alScrollear({ offset: 8, alto: ALTO, contenido: 916 });
    position.alCambiarTamaño(1600);
    expect(position.awayFromEnd()).toBe(false);
  });

  it('a finger that goes up brings it, and «bajar» takes it away at once', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(7838);
    arrastrarHasta(position, 2000, 7838);
    expect(position.awayFromEnd()).toBe(true);
    position.stickToEnd();
    expect(position.awayFromEnd()).toBe(false);
  });
});

/**
 * A scroll that the app makes with an animation («bajar», the last message, the
 * keyboard) comes with Android's momentum events and no drag before them. Read
 * as a finger, it let the list go half way: the arrow blinked when pressed and
 * stayed on «IA links» (emulator, 16/12).
 */
describe('PosicionEnLaLista: a fling needs a finger first', () => {
  const measures = (offset: number) => ({ offset, alto: ALTO, contenido: 7838 });

  it('going down by itself, half way it keeps following the end: no arrow', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(7838);
    arrastrarHasta(position, 2000, 7838);
    position.stickToEnd();
    position.startFling();
    expect(position.alScrollear(measures(4000))).toBe(true);
    expect(position.awayFromEnd()).toBe(false);
    // A card that grows meanwhile is still followed.
    expect(position.alCambiarTamaño(8200)).toBe('seguir');
  });

  it('a program scroll that stops short does not let go either', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(7838);
    position.startFling();
    expect(position.endFling(measures(4000))).toBe(true);
  });

  it('the fling after a drag is the finger, until it stops', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(7838);
    arrastrarHasta(position, 7838 - ALTO - 100, 7838);
    position.startFling();
    expect(position.alScrollear(measures(3000))).toBe(false);
    expect(position.endFling(measures(2500))).toBe(false);
    expect(position.awayFromEnd()).toBe(true);
  });

  it('let go at a divider, a program scroll that ends at the end sticks it', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(7838);
    position.releaseFromEnd();
    position.startFling();
    expect(position.endFling(measures(7838 - ALTO))).toBe(true);
    expect(position.alCambiarTamaño(8000)).toBe('seguir');
  });
});

/** Once placed and shown (16/12): let go at a divider of the last screen, the chat is at its end and follows it. */
describe('PosicionEnLaLista.settle', () => {
  const openedAt = (offset: number, contenido: number) => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(contenido);
    position.releaseFromEnd();
    position.alScrollear({ offset, alto: ALTO, contenido });
    position.settle();
    return position;
  };

  it('the divider fits on the last screen: what arrives is followed', () => {
    expect(openedAt(3000 - ALTO, 3000).alCambiarTamaño(3080)).toBe('seguir');
  });

  it('the divider is further up: it stays there, with the arrow', () => {
    const position = openedAt(100, 3000);
    expect(position.alCambiarTamaño(3080)).toBeUndefined();
    expect(position.awayFromEnd()).toBe(true);
  });

  it('let go at the divider before any scroll event: a picture that loads later does not take it to the end (José 18/12)', () => {
    const position = new PosicionEnLaLista();
    position.alCambiarTamaño(8460);
    position.releaseFromEnd();
    position.settle();
    expect(position.followsEnd()).toBe(false);
    expect(position.alCambiarTamaño(8900)).toBeUndefined();
  });
});
