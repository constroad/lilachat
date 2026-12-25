import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BotFilesAlbum } from './BotFilesAlbum';
import { WhatsappMarksContext, type WhatsappMarksValue } from '../spaces/clients/whatsapp/WhatsappMarkChipWeb';

afterEach(cleanup);

const photo = (n: number) => ({ url: `https://lila.constroad.com/f/${n}.jpg`, mime: 'image/jpeg' });

/** A bot's files as a person's album (`specs/BOTS-API.spec.md` c-duovicies). */
describe('BotFilesAlbum', () => {
  it('draws one tile per file up to four and «+N» for the rest', () => {
    // Arrange
    const files = [1, 2, 3, 4, 5, 6].map(photo);
    // Act
    render(<BotFilesAlbum seq={9} files={files} />);
    // Assert
    expect(screen.getByTestId('album-app-9')).toBeTruthy();
    expect(screen.getByText('+2')).toBeTruthy();
  });

  it('marks a video with a play sign and no image when it has no thumbnail', () => {
    // Arrange
    const files = [photo(1), { url: 'https://lila.constroad.com/f/v.mp4', mime: 'video/mp4' }];
    // Act
    render(<BotFilesAlbum seq={3} files={files} />);
    // Assert
    expect(screen.getByTestId('album-app-foto-3-1').querySelector('img')).toBeNull();
    expect(screen.getByTestId('album-app-foto-3-1').querySelector('svg')).toBeTruthy();
  });

  it('a tap opens the viewer on that file', () => {
    // Arrange
    render(<BotFilesAlbum seq={4} files={[photo(1), photo(2)]} />);
    // Act
    fireEvent.click(screen.getByTestId('album-app-foto-4-1'));
    // Assert
    const shown = [...document.querySelectorAll('img')].filter((img) => img.getAttribute('src')?.endsWith('/2.jpg'));
    expect(shown.length).toBeGreaterThan(1);
  });
});

/** José 25/12: «cuando toque una foto que salga en opciones el CTA de enviar a WhatsApp con mensaje para editar por foto». */
const PHOTO = { url: 'https://lila.constroad.com/files/c/drive/foto-1.jpg', thumbUrl: 'https://lila.constroad.com/files/c/drive/foto-1-t.jpg', mime: 'image/jpeg', name: 'foto-1.jpg' };
const OTHER = { url: 'https://lila.constroad.com/files/c/drive/foto-2.jpg', mime: 'image/jpeg', name: 'foto-2.jpg' };
const CAPTION = 'Fisura en la losa\nUbicación: Eje 3';

function draw(sendBotFile?: WhatsappMarksValue['sendBotFile']) {
  const value: WhatsappMarksValue = { marks: new Map(), groupName: 'Recapeo', offerFor: () => undefined, ...(sendBotFile ? { sendBotFile } : {}) };
  render(
    <WhatsappMarksContext.Provider value={value}>
      <BotFilesAlbum seq={9} files={[PHOTO, OTHER]} caption={CAPTION} />
    </WhatsappMarksContext.Provider>
  );
}

describe('a bot album and the client WhatsApp group', () => {
  it('the photo on screen offers «Enviar al grupo de WhatsApp» with the observation to edit', () => {
    // Arrange
    const sendBotFile = vi.fn();
    draw(sendBotFile);
    // Act
    fireEvent.click(screen.getByTestId('album-app-foto-9-1'));
    fireEvent.click(screen.getByTestId('visor-accion'));
    // Assert
    expect(sendBotFile).toHaveBeenCalledWith({ seq: 9, place: 1, file: OTHER, caption: CAPTION });
  });

  it('who cannot send to the group gets the viewer without it', () => {
    // Act
    draw();
    fireEvent.click(screen.getByTestId('album-app-foto-9-0'));
    // Assert
    expect(screen.queryByTestId('visor-accion')).toBeNull();
  });
});
