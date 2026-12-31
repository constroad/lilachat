import { describe, expect, it } from 'vitest';
import { CAD_CARD_TEXT, cadCardMeta, cadMenuItemsOf, cadMoreTriggersOf, cadPreviewTextOf, cadSheetMetaOf, cadThumbOf, cadThumbPath, cadPdfButtonOf, cadThumbStateOf, cadVersionOf, whatsappFileThumbPath } from './cadCard.js';

/** José 29/12: the CAD file card (prototype `cad-card`): its picture, its line and its actions' words. */
describe('cadVersionOf', () => {
  it('names the AutoCAD that wrote a DWG from its first bytes', () => {
    // Act / Assert
    expect(cadVersionOf('AC1032\u0000\u0000')).toBe('AutoCAD 2018');
    expect(cadVersionOf('AC1027')).toBe('AutoCAD 2013');
    expect(cadVersionOf('AC1024')).toBe('AutoCAD 2010');
    expect(cadVersionOf('AC1021')).toBe('AutoCAD 2007');
    expect(cadVersionOf('AC1018')).toBe('AutoCAD 2004');
    expect(cadVersionOf('AC1015')).toBe('AutoCAD 2000');
    expect(cadVersionOf('AC1014')).toBe('AutoCAD R14');
  });

  it('reads a DXF header\'s $ACADVER, and says nothing for anything else', () => {
    // Act / Assert
    expect(cadVersionOf('  0\nSECTION\n  2\nHEADER\n  9\n$ACADVER\n  1\nAC1024\n  9\n$DWGCODEPAGE')).toBe('AutoCAD 2010');
    expect(cadVersionOf('  9\r\n$ACADVER\r\n  1\r\nAC1032\r\n')).toBe('AutoCAD 2018');
    expect(cadVersionOf('AC9999')).toBeNull();
    expect(cadVersionOf('%PDF-1.7')).toBeNull();
    expect(cadVersionOf('')).toBeNull();
  });
});

describe('cadCardMeta', () => {
  it('design A (José 30/12): how big and which AutoCAD, under the name; «Plano CAD» only when nothing else is known', () => {
    // Act / Assert
    expect(cadCardMeta(15_309_209, 'AutoCAD 2018')).toBe('15 MB · AutoCAD 2018');
    expect(cadCardMeta(undefined, 'AutoCAD 2010')).toBe('AutoCAD 2010');
    expect(cadCardMeta(20_154, null)).toBe('20 KB');
    expect(cadCardMeta(undefined, null)).toBe('Plano CAD');
  });

  it('the options sheet\'s head says what the file is before its size and AutoCAD', () => {
    // Act / Assert
    expect(cadSheetMetaOf(15_309_209, 'AutoCAD 2018')).toBe('Plano CAD · 15 MB · AutoCAD 2018');
    expect(cadSheetMetaOf(undefined, null)).toBe('Plano CAD');
  });
});

describe('cadThumbOf', () => {
  it('keeps the version and only WebP or PNG pictures as data', () => {
    // Act
    const thumb = cadThumbOf({ version: 'AutoCAD 2018', dark: 'data:image/webp;base64,AAAA', light: 'https://evil.test/x.png' });
    // Assert
    expect(thumb).toEqual({ version: 'AutoCAD 2018', dark: 'data:image/webp;base64,AAAA', light: null });
  });

  it('a plan that cannot be drawn has no pictures; a broken answer is no answer', () => {
    // Act / Assert
    expect(cadThumbOf({ version: null, dark: null, light: null })).toEqual({ version: null, dark: null, light: null });
    expect(cadThumbOf('nothing')).toBeNull();
    expect(cadThumbOf({ version: 3 })).toEqual({ version: null, dark: null, light: null });
  });
});

describe('the card\'s addresses and words', () => {
  it('the picture lives next to the plan and the PDF, in the chat and in the WhatsApp tab', () => {
    // Act / Assert
    expect(cadThumbPath('c1', 4)).toBe('/api/chats/c1/files/4/plan-thumb');
    expect(whatsappFileThumbPath('s1', 'cli', 'm1')).toBe('/api/workspaces/s1/clients/cli/whatsapp/files/m1/plan-thumb');
    expect(CAD_CARD_TEXT.download('dwg')).toBe('Descargar original (.dwg)');
    expect(CAD_CARD_TEXT.more).toBe('Más opciones');
  });
});

describe('cadThumbStateOf', () => {
  it('a picture shows; a plan without one, or an answer that never came, is the clean tile', () => {
    // Arrange
    const thumb = { version: 'AutoCAD 2018', dark: 'data:image/webp;base64,AAAA', light: 'data:image/webp;base64,BBBB' };
    // Act / Assert
    expect(cadThumbStateOf({ readiness: 'ready', body: thumb })).toEqual({ state: 'ready', thumb });
    expect(cadThumbStateOf({ readiness: 'ready', body: { version: 'AutoCAD 2010', dark: null, light: null } })).toEqual({ state: 'none', version: 'AutoCAD 2010' });
    expect(cadThumbStateOf({ readiness: 'generating', body: null })).toEqual({ state: 'none', version: null });
    expect(cadThumbStateOf({ readiness: 'failed', body: { message: 'x' } })).toEqual({ state: 'none', version: null });
  });
});

describe('cadPdfButtonOf', () => {
  it('posts the PDF in a chat, «Convirtiendo…» while it works; where it would reach the client\'s group it is only seen', () => {
    // Act / Assert
    expect(cadPdfButtonOf(false, false)).toEqual({ label: 'Convertir a PDF', busy: false });
    expect(cadPdfButtonOf(false, true)).toEqual({ label: 'Convirtiendo…', busy: true });
    expect(cadPdfButtonOf(true, true)).toEqual({ label: 'Ver como PDF', busy: false });
  });
});

describe('cadPreviewTextOf', () => {
  it('says the preview is on its way or that there is none; a ready picture needs no words', () => {
    // Act / Assert
    expect(cadPreviewTextOf('loading')).toBe('Preparando vista previa…');
    expect(cadPreviewTextOf('none')).toBe('Vista previa no disponible');
    expect(cadPreviewTextOf('ready')).toBeNull();
  });
});

describe('cadMenuItemsOf', () => {
  it('in a chat: the original, another app and «Reenviar», in that order', () => {
    // Act / Assert
    expect(cadMenuItemsOf({ openWith: true, forward: true })).toEqual(['descargar', 'otra-app', 'reenviar']);
  });

  it('the WhatsApp tab cannot forward, and the web has no other app to open it with: those rows are not offered', () => {
    // Act / Assert
    expect(cadMenuItemsOf({ openWith: true, forward: false })).toEqual(['descargar', 'otra-app']);
    expect(cadMenuItemsOf({ openWith: false, forward: true })).toEqual(['descargar', 'reenviar']);
    expect(cadMenuItemsOf({ openWith: false, forward: false })).toEqual(['descargar']);
  });
});

describe('cadMoreTriggersOf', () => {
  it('on the web the chevron shows on hover or focus where there is a mouse, and a right click opens the menu', () => {
    // Act / Assert
    expect(cadMoreTriggersOf({ platform: 'web', selectable: true })).toEqual({ revealOnHover: true, contextMenu: true, longPress: false });
  });

  it('on the APK the chevron is always there; a long press opens the menu only where it does not select the message', () => {
    // Act / Assert
    expect(cadMoreTriggersOf({ platform: 'apk', selectable: false })).toEqual({ revealOnHover: false, contextMenu: false, longPress: true });
    expect(cadMoreTriggersOf({ platform: 'apk', selectable: true })).toEqual({ revealOnHover: false, contextMenu: false, longPress: false });
  });
});
