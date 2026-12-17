import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BurstReceipt } from '@lilachat/shared';
import { openWebCamera, type WebCameraAsk } from './cameraRequests';
import { stampOfFile } from './shotStamp';
import { WebCameraHost } from './WebCamera';

const settle = () => act(async () => undefined);
const tap = async (testId: string) => {
  fireEvent.click(screen.getByTestId(testId));
  await settle();
};
const shoot = () => tap('disparador');

async function opened(ask: WebCameraAsk) {
  const closed = vi.fn();
  render(<WebCameraHost />);
  act(() => void openWebCamera(ask).then(closed));
  await settle();
  return { closed };
}

/** Whoever asks, with the end of each upload in the test's hand. */
function asker(options: { removable?: boolean } = {}) {
  const shots: { file: File; land: (sent: boolean) => Promise<void>; remove: () => void }[] = [];
  const onShot = (file: File): BurstReceipt => {
    let land: (sent: boolean) => void = () => undefined;
    const sent = new Promise<boolean>((resolve) => (land = resolve));
    const remove = vi.fn();
    shots.push({ file, land: async (ok) => (land(ok), settle()), remove });
    return { sent, ...(options.removable === false ? {} : { remove }) };
  };
  return { shots, onShot };
}

beforeEach(() => {
  let made = 0;
  URL.createObjectURL = vi.fn(() => `blob:${(made += 1)}`);
  URL.revokeObjectURL = vi.fn();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [], getVideoTracks: () => [] })) } });
  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1920);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['x'], { type: 'image/jpeg' })));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
});

// José 17/12: «¿cómo tomo otra foto?».
describe('the camera that stays open', () => {
  it('takes two without closing: each one leaves at once, with its stamp and no review', async () => {
    const { shots, onShot } = asker();
    const { closed } = await opened({ title: 'Evidencia', burst: { onShot } });
    expect(screen.getByTestId('btn-listo-camara')).toHaveTextContent('Cancelar');
    await shoot();
    await shoot();
    expect(shots).toHaveLength(2);
    expect(stampOfFile(shots[1]!.file)).toMatchObject({ timemark: true });
    expect(screen.queryByTestId('usar-toma')).toBeNull();
    expect(screen.getByTestId('miniatura-camara')).toHaveTextContent('2');
    expect(screen.getByTestId('miniatura-camara')).toHaveAccessibleName('Ver lo que tomaste: 2 fotos');
    expect(screen.getByTestId('btn-listo-camara')).toHaveTextContent('Listo · 2 fotos');
    expect(screen.getByTestId('anillo-subiendo')).toBeInTheDocument();
    expect(closed).not.toHaveBeenCalled();
    await shots[0]!.land(true);
    await shots[1]!.land(true);
    expect(screen.queryByTestId('anillo-subiendo')).toBeNull();
    await tap('btn-listo-camara');
    expect(closed).toHaveBeenCalledWith(null);
    expect(screen.queryByTestId('camara-web')).toBeNull();
  });

  it('with nothing taken the button cancels, and the gallery is at hand', async () => {
    const { closed } = await opened({ title: 'Evidencia', burst: { onShot: asker().onShot } });
    expect(screen.getByTestId('galeria')).toBeInTheDocument();
    await tap('btn-listo-camara');
    expect(closed).toHaveBeenCalledWith(null);
  });

  it('«Lo que tomaste» removes one and goes on; empty, it is «Cancelar» again', async () => {
    const { shots, onShot } = asker();
    await opened({ title: 'Evidencia', burst: { onShot } });
    await shoot();
    await shoot();
    await tap('miniatura-camara');
    await tap('quitar-toma-0');
    expect(shots[0]!.remove).toHaveBeenCalledTimes(1);
    expect(shots[1]!.remove).not.toHaveBeenCalled();
    await tap('seguir-tomando');
    expect(screen.queryByTestId('lo-que-tomaste')).toBeNull();
    expect(screen.getByTestId('btn-listo-camara')).toHaveTextContent('Listo · 1 foto');
    await tap('miniatura-camara');
    await tap('quitar-toma-0');
    expect(screen.getByTestId('lo-que-tomaste')).toHaveTextContent('No queda ninguna');
    await tap('seguir-tomando');
    expect(screen.getByTestId('btn-listo-camara')).toHaveTextContent('Cancelar');
  });

  it('one that cannot be taken back has no ✕, and a tap shows it big', async () => {
    await opened({ title: 'Drive', burst: { onShot: asker({ removable: false }).onShot } });
    await shoot();
    await tap('miniatura-camara');
    expect(screen.queryByTestId('quitar-toma-0')).toBeNull();
    fireEvent.click(screen.getByLabelText('Ver la foto 1'));
    expect(screen.getByTestId('toma-grande')).toBeInTheDocument();
  });

  it('rests when the last one that fits is in, also from the gallery, and wakes with room', async () => {
    const { shots, onShot } = asker();
    await opened({ title: 'Fotos', burst: { max: 2, onShot } });
    const picked = ['a', 'b', 'c'].map((name) => new File(['x'], `${name}.jpg`, { type: 'image/jpeg' }));
    fireEvent.change(screen.getByTestId('galeria-camara'), { target: { files: picked } });
    expect(shots.map((shot) => shot.file.name)).toEqual(['a.jpg', 'b.jpg']);
    expect(stampOfFile(shots[0]!.file)).toBeUndefined();
    expect(screen.getByTestId('disparador')).toBeDisabled();
    expect(screen.getByTestId('aviso-camara')).toHaveTextContent('Ya están las 2');
    await tap('miniatura-camara');
    await tap('quitar-toma-1');
    expect(screen.getByTestId('disparador')).toBeEnabled();
  });

  it('one that failed is marked and said', async () => {
    const { shots, onShot } = asker();
    await opened({ title: 'Evidencia', burst: { onShot } });
    await shoot();
    expect(screen.getByTestId('aviso-camara')).toHaveTextContent('Se suben solas, puedes seguir');
    await shots[0]!.land(false);
    expect(screen.getByTestId('aviso-camara')).toHaveTextContent('Una no subió');
    await tap('miniatura-camara');
    expect(screen.getByTestId('toma-0')).toHaveTextContent('No subió');
  });
});

describe('one photo', () => {
  it('is reviewed: again, or used with its stamp', async () => {
    const { closed } = await opened({ title: 'Foto del termómetro' });
    await shoot();
    expect(screen.getByTestId('revision-foto')).toBeInTheDocument();
    expect(screen.queryByTestId('btn-listo-camara')).toBeNull();
    await tap('repetir-toma');
    expect(closed).not.toHaveBeenCalled();
    await shoot();
    await tap('usar-toma');
    const file = closed.mock.calls[0]![0] as File;
    expect(file.name).toMatch(/^foto-\d+\.jpg$/);
    expect(stampOfFile(file)).toMatchObject({ timemark: true });
  });

  it('a form that takes only what is shot now offers no gallery', async () => {
    await opened({ title: 'Foto', gallery: false });
    expect(screen.queryByTestId('galeria')).toBeNull();
  });

  it('a new ask is a new camera, without the shots of the one before', async () => {
    await opened({ title: 'Primera', burst: { onShot: asker().onShot } });
    await shoot();
    act(() => void openWebCamera({ title: 'Segunda', burst: { onShot: asker().onShot } }));
    await settle();
    expect(screen.queryByTestId('miniatura-camara')).toBeNull();
    expect(screen.getByTestId('btn-listo-camara')).toHaveTextContent('Cancelar');
  });

  it('without permission it says so and can still be closed', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => Promise.reject(new DOMException('no', 'NotAllowedError')) } });
    const { closed } = await opened({ title: 'Foto' });
    expect(screen.getByTestId('aviso-camara')).toHaveTextContent('Permite la cámara en el navegador');
    expect(screen.getByTestId('disparador')).toBeDisabled();
    await tap('btn-listo-camara');
    expect(closed).toHaveBeenCalledWith(null);
  });
});

// José 17/12: «en la misma pantalla debería permitirme editar y no cerrar la foto y abrir otra pantalla».
describe('a number read and corrected over its photo', () => {
  const measureOf = (over: object = {}) => ({ saved: null, read: vi.fn(() => ({ preview: 'blob:x', reading: Promise.resolve({ value: 146, message: '' }), keep: vi.fn() })), save: vi.fn(async (): Promise<string | null> => null), ...over });

  it('the shot stays, its number is proposed, corrected and saved, and only then it closes', async () => {
    const measure = measureOf();
    const { closed } = await opened({ title: 'Temperatura', gallery: false, measure });
    await shoot();
    expect(screen.getByTestId('revision-foto')).toBeVisible();
    expect(await screen.findByText('Sí, 146 °C')).toBeVisible();
    fireEvent.change(screen.getByTestId('temperatura'), { target: { value: '151' } });
    expect(measure.save).not.toHaveBeenCalled();
    await tap('guardar-temperatura');
    expect(measure.save).toHaveBeenCalledWith(expect.objectContaining({ typed: '151' }), expect.objectContaining({ preview: 'blob:x' }));
    expect(measure.read).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledWith(null);
  });

  it('not saved: it says why and everything stays; by hand and over the kept photo nothing is read', async () => {
    const measure = measureOf({ saved: 148, picture: 'https://x/t.jpg', save: vi.fn(async () => 'Sin conexión con Portal.') });
    const { closed } = await opened({ title: 'Temperatura', gallery: false, measure });
    expect(screen.getByTestId('revision-foto')).toHaveAttribute('src', 'https://x/t.jpg');
    expect(screen.getByTestId('temperatura')).toHaveValue('148');
    await tap('guardar-temperatura');
    expect(screen.getByTestId('aviso-lectura')).toHaveTextContent('Sin conexión con Portal.');
    await tap('volver-a-tomar');
    await tap('temperatura-a-mano');
    expect(screen.getByTestId('temperatura')).toHaveValue('148');
    expect([measure.read.mock.calls.length, closed.mock.calls.length]).toEqual([0, 0]);
  });
});
