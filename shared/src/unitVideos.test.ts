import { describe, expect, it, vi } from 'vitest';
import { fieldDocumentOf, sectionFormOf, type FieldDocument, type RepeatItem, type RepeatSection } from './fieldDocument';
import { sectionPhotos } from './reportSaves';
import { newFieldJob, type FieldJob } from './fieldQueue';
import { attachUnitVideo, removableVideoId, sendUnitVideoJob, unitVideoJobOf, unitVideoLengthRefusal, unitVideoRequest, unitVideosOf, unitVideosTitle, unitVideosWaiting, unitVideosWaitingLine, unitVideoViewOf, UNIT_VIDEO_FAILED, UNIT_VIDEOS_MAX, type UnitVideoDoor } from './unitVideos';

/**
 * Portal 44525ae4 (José 30/11: «que también vayan los videos»): each CTL-PIS unit lists its optional
 * videos in a section of its own, with a template entry whose form `videos` has NO schema in `forms`.
 */
const video = (id: string, extra: Record<string, unknown> = {}) => ({ id, url: `https://lila.example/files/${id}.mp4`, thumb_url: `https://lila.example/files/.thumbs/${id}.jpg`, fecha: '2026-11-30', hora: '09:10', progresiva: '', descripcion: 'Video adicional', medio: 'video', ...extra });
const template = [
  { id: 'datos', title: 'Datos', required: true, form: 'unidad' },
  { id: 'foto-ingreso', title: 'Foto de ingreso', required: true, form: 'fotos', tool: 'agregar_foto_de_informe', photoKind: 'ingreso', requireLocation: true },
  { id: 'foto-adicional', title: 'Foto adicional', required: false, form: 'fotos', tool: 'agregar_foto_adicional', photoKind: 'adicional', requireLocation: true, max: 10 },
  { id: 'videos', title: 'Videos adicionales', required: false, form: 'videos', tool: 'agregar_video_adicional', max: 5 },
];

function documentWith(videos: unknown[], status = 'draft'): FieldDocument {
  const sections = [
    { id: 'datos', state: 'empty', summary: [], values: {}, results: [] },
    { id: 'foto-ingreso', state: 'empty', values: { fotos: [] }, results: [] },
    { id: 'foto-adicional', state: 'empty', values: { fotos: [] }, results: [] },
    { id: 'videos', state: videos.length ? 'done' : 'empty', values: { videos }, results: [] },
  ];
  const body = {
    id: '6aed0a1b2c3d4e5f60718293', type: 'CTL-PIS', title: 'Control de pista', status,
    forms: { unidad: { type: 'object', properties: { horaLlegada: { type: 'string', title: 'Hora' } } }, fotos: { type: 'object', properties: { foto: { type: 'string', title: 'Foto', 'x-input': 'photo' } }, required: ['foto'] } },
    sections: [{ id: 'unidades', kind: 'repeat', title: 'Unidades', required: true, state: 'partial', summary: [], results: [], itemTitle: 'Unidad', addLabel: '', canAdd: false, min: 1, template, items: [{ id: '6aed0a1b2c3d4e5f607182aa', title: 'Unidad 1 · BBE 942', summary: [], results: [], sections }] }],
    publish: { label: 'Publicar informe', missing: [] },
  };
  return fieldDocumentOf(body)!;
}
const unitOf = (document: FieldDocument): RepeatItem => (document.sections[0] as RepeatSection).items[0]!;

describe('the videos section Portal sends (Portal 44525ae4)', () => {
  it('opens the document although `videos` has no form schema', () => {
    // Arrange
    const document = documentWith([video('v1')]);
    // Act
    const found = unitVideosOf(unitOf(document));
    // Assert
    expect(document).not.toBeNull();
    expect(found?.videos).toEqual([{ id: 'v1', url: 'https://lila.example/files/v1.mp4', thumbUrl: 'https://lila.example/files/.thumbs/v1.jpg', date: '2026-11-30', hour: '09:10', caption: 'Video adicional' }]);
    expect(found?.full).toBe(false);
  });

  it('never counts a video as a photo of the unit', () => {
    const item = unitOf(documentWith([video('v1')]));
    expect(item.sections.flatMap((section) => sectionPhotos(section))).toEqual([]);
  });

  it('opens no form for the videos section: it is filled by its own tool', () => {
    const document = documentWith([]);
    expect(sectionFormOf(document, { sectionId: 'unidades', itemId: unitOf(document).id, key: 'videos' })).toBeNull();
  });

  it('is full at five videos', () => {
    const videos = Array.from({ length: UNIT_VIDEOS_MAX }, (_, index) => video(`v${index}`));
    expect(unitVideosOf(unitOf(documentWith(videos)))?.full).toBe(true);
  });

  it('leaves out an entry without url and one that says it is not a video', () => {
    const found = unitVideosOf(unitOf(documentWith([video('v1'), video('v2', { url: '' }), video('v3', { medio: 'foto' })])));
    expect(found?.videos.map((one) => one.id)).toEqual(['v1']);
  });

  it('is null for a unit whose template has no videos', () => {
    const item = unitOf(documentWith([]));
    expect(unitVideosOf({ ...item, sections: item.sections.filter((one) => one.id !== 'videos') })).toBeNull();
  });

  it('still refuses a document whose other template entry names an unknown form', () => {
    const body = { id: 'r', type: 'CTL-PIS', title: 'T', status: 'draft', forms: {}, sections: [{ id: 'u', kind: 'repeat', title: 'U', template: [{ id: 'x', title: 'X', form: 'nada' }], items: [] }], publish: {} };
    expect(fieldDocumentOf(body)).toBeNull();
  });

  it('refuses a video past 60 seconds before it leaves the phone; an unknown length goes', () => {
    expect(unitVideoLengthRefusal(61)).toBe('El video dura más de 60 segundos.');
    expect(unitVideoLengthRefusal(60)).toBeNull();
    expect(unitVideoLengthRefusal(undefined)).toBeNull();
  });

  it('says how many there are in the strip title', () => {
    expect(unitVideosTitle(2)).toBe('Videos adicionales · opcional (2)');
  });
});

describe('taking a video out (quitar_foto_de_informe)', () => {
  it('gives its id on a draft', () => {
    const document = documentWith([video('v1')]);
    expect(removableVideoId(document, unitVideosOf(unitOf(document))!.videos[0]!)).toBe('v1');
  });

  it('gives nothing once published: Portal keeps its media', () => {
    const document = documentWith([video('v1')], 'completed');
    expect(removableVideoId(document, unitVideosOf(unitOf(document))!.videos[0]!)).toBeNull();
  });
});

describe('the viewer of a video', () => {
  it('opens it as a video, among the other videos of the unit', () => {
    const videos = unitVideosOf(unitOf(documentWith([video('v1'), video('v2')])))!.videos;
    const view = unitVideoViewOf(videos, videos[1]!.url);
    expect(view?.file).toMatchObject({ url: videos[1]!.url, mime: 'video/mp4' });
    expect(view?.siblings).toHaveLength(2);
  });
});

describe('the request of agregar_video_adicional', () => {
  it('carries exactly the report, the unit, the video and the hour', () => {
    expect(unitVideoRequest({ reportId: 'r1', unitId: 'd1', videoId: 'm1', at: '2026-11-30T14:10:00.000Z' })).toEqual({ kind: 'unit_video', report_id: 'r1', tramo_id: 'd1', video_id: 'm1', at: '2026-11-30T14:10:00.000Z', forms: expect.any(Number) });
  });

  it('carries the description only with text', () => {
    expect(unitVideoRequest({ reportId: 'r1', unitId: 'd1', videoId: 'm1', description: '  Rodillo ' })).toMatchObject({ descripcion: 'Rodillo' });
    expect(unitVideoRequest({ reportId: 'r1', unitId: 'd1', videoId: 'm1', description: '  ' })).not.toHaveProperty('descripcion');
  });
});

const opened = { ok: true as const, data: { commandId: 'c1', appId: 'a', appName: 'Portal', outcome: 'form' as const } };
const doorWith = (overrides: Partial<UnitVideoDoor> = {}): UnitVideoDoor => ({
  open: vi.fn(async () => opened),
  submit: vi.fn(async () => ({ ok: true as const, outcome: { ...opened.data, outcome: 'ephemeral' as const, response: { responseType: 'ephemeral' as const, text: 'Video agregado a la unidad.' } } })),
  notice: vi.fn(async () => null),
  ...overrides,
});

describe('attaching the uploaded video to the unit', () => {
  it('is done when Portal answers', async () => {
    expect(await attachUnitVideo(doorWith())).toEqual({ ok: true });
  });

  it('a repeated video is Portal’s «ya estaba», a success too', async () => {
    const door = doorWith({ submit: vi.fn(async () => ({ ok: true as const, outcome: { ...opened.data, outcome: 'ephemeral' as const, response: { responseType: 'ephemeral' as const, text: 'Ese video ya estaba en la unidad.' } } })) });
    expect(await attachUnitVideo(door)).toEqual({ ok: true });
  });

  it('says Portal’s refusal on `videoId` as it is', async () => {
    const door = doorWith({ submit: vi.fn(async () => ({ ok: false as const, status: 422, errors: { videoId: 'Ese video no está en el Drive de este servicio: súbelo con subir_al_drive.' } })) });
    expect(await attachUnitVideo(door)).toEqual({ ok: false, message: 'Ese video no está en el Drive de este servicio: súbelo con subir_al_drive.', noSignal: false });
  });

  it('a tool not approved yet (502) gives the clear message, never a crash', async () => {
    const door = doorWith({ submit: vi.fn(async () => ({ ok: false as const, status: 502, message: 'upstream unavailable' })) });
    expect(await attachUnitVideo(door)).toEqual({ ok: false, message: UNIT_VIDEO_FAILED, noSignal: false });
  });

  it('an unavailable tool answered as a failure gives the clear message too', async () => {
    const door = doorWith({ submit: vi.fn(async () => ({ ok: true as const, outcome: { ...opened.data, outcome: 'failed' as const, message: 'tool unavailable' } })) });
    expect(await attachUnitVideo(door)).toEqual({ ok: false, message: UNIT_VIDEO_FAILED, noSignal: false });
  });

  it('without network it waits for the signal', async () => {
    const door = doorWith({ open: vi.fn(async () => ({ ok: false as const })) });
    expect(await attachUnitVideo(door)).toEqual({ ok: false, message: UNIT_VIDEO_FAILED, noSignal: true });
  });

  it('a slow answer is read on the socket', async () => {
    const door = doorWith({ submit: vi.fn(async () => ({ ok: true as const, outcome: { ...opened.data, outcome: 'pending' as const } })), notice: vi.fn(async () => ({ commandId: 'c1', appId: 'a', appName: 'Portal', response: { responseType: 'ephemeral' as const, text: 'Video agregado a la unidad.' } })) });
    expect(await attachUnitVideo(door)).toEqual({ ok: true });
  });

  it('a throw of the door is a failure, never a crash', async () => {
    const door = doorWith({ open: vi.fn(async () => { throw new Error('boom'); }) });
    expect(await attachUnitVideo(door)).toEqual({ ok: false, message: UNIT_VIDEO_FAILED, noSignal: true });
  });
});

const scope = { spaceId: 's', clientId: 'c', serviceId: 'srv', chatId: 'ch' };
const file = { key: 'f1', ref: 'file:///v.mp4', name: 'video.mp4', mime: 'video/mp4', seconds: 12 };
const job = (done: Record<string, string> = {}): FieldJob => ({ ...unitVideoJobOf({ key: 'k1', scope, payload: { reportId: 'r1', unitId: 'd1', at: '2026-11-30T14:10:00.000Z' }, file, now: 0 }), done });

describe('the field job of a unit video (APK, without signal)', () => {
  it('uploads to the Drive with its own key, then ties the video to the unit', async () => {
    // Arrange
    const upload = vi.fn(async () => ({ ok: true as const, mediaId: 'm1' }));
    const attach = vi.fn(async () => ({ ok: true as const }));
    // Act
    const verdict = await sendUnitVideoJob(job(), { upload, attach, uploadVerdict: () => ({ outcome: 'retry', reached: false }) });
    // Assert
    expect(upload).toHaveBeenCalledWith(file, 'k1');
    expect(attach).toHaveBeenCalledWith(expect.objectContaining({ kind: 'unit_video', report_id: 'r1', tramo_id: 'd1', video_id: 'm1', at: '2026-11-30T14:10:00.000Z' }));
    expect(verdict).toEqual({ outcome: 'done' });
  });

  it('a retry never uploads again what Portal already has', async () => {
    const upload = vi.fn();
    const attach = vi.fn(async () => ({ ok: true as const }));
    await sendUnitVideoJob(job({ videoId: 'm1' }), { upload, attach, uploadVerdict: () => ({ outcome: 'done' }) });
    expect(upload).not.toHaveBeenCalled();
  });

  it('a refused tie keeps the uploaded id and says the clear message', async () => {
    const attach = vi.fn(async () => ({ ok: false as const, message: UNIT_VIDEO_FAILED, noSignal: false }));
    const verdict = await sendUnitVideoJob(job(), { upload: async () => ({ ok: true, mediaId: 'm1' }), attach, uploadVerdict: () => ({ outcome: 'done' }) });
    expect(verdict).toEqual({ outcome: 'refuse', message: UNIT_VIDEO_FAILED, done: { videoId: 'm1' } });
  });

  it('no signal at the tie waits, keeping the uploaded id', async () => {
    const attach = vi.fn(async () => ({ ok: false as const, message: UNIT_VIDEO_FAILED, noSignal: true }));
    const verdict = await sendUnitVideoJob(job(), { upload: async () => ({ ok: true, mediaId: 'm1' }), attach, uploadVerdict: () => ({ outcome: 'done' }) });
    expect(verdict).toEqual({ outcome: 'retry', reached: false, done: { videoId: 'm1' } });
  });

  it('a failed upload is judged by the upload’s watch', async () => {
    const attach = vi.fn();
    const verdict = await sendUnitVideoJob(job(), { upload: async () => ({ ok: false, message: 'El video dura más de 60 segundos.' }), attach, uploadVerdict: (result) => ({ outcome: 'refuse', message: result.message }) });
    expect(verdict).toEqual({ outcome: 'refuse', message: 'El video dura más de 60 segundos.' });
    expect(attach).not.toHaveBeenCalled();
  });

  it('an upload without the file id cannot be tied', async () => {
    const verdict = await sendUnitVideoJob(job(), { upload: async () => ({ ok: true }), attach: vi.fn(), uploadVerdict: () => ({ outcome: 'done' }) });
    expect(verdict).toEqual({ outcome: 'refuse', message: UNIT_VIDEO_FAILED });
  });

  it('a job whose file is gone and was never uploaded is refused', async () => {
    const verdict = await sendUnitVideoJob({ ...job(), files: [] }, { upload: vi.fn(), attach: vi.fn(), uploadVerdict: () => ({ outcome: 'done' }) });
    expect(verdict.outcome).toBe('refuse');
  });

  it('counts the videos of a unit still waiting on the phone', () => {
    const other = newFieldJob({ key: 'x', kind: 'drive_file', scope, label: 'Video al Drive', payload: {}, files: [], now: 0 });
    const refused = { ...job(), key: 'k2', refusal: UNIT_VIDEO_FAILED };
    expect(unitVideosWaiting([job(), other, refused], 'd1')).toBe(1);
    expect(unitVideosWaiting([job()], 'd2')).toBe(0);
    expect(unitVideosWaitingLine(1)).toBe('1 video en el teléfono');
    expect(unitVideosWaitingLine(2)).toBe('2 videos en el teléfono');
  });
});
