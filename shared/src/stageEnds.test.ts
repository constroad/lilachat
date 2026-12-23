import { describe, expect, it } from 'vitest';
import {
  STAGE_AMOUNTS,
  fixLineOf,
  fixProblemOf,
  progressProblemOf,
  nextStageName,
  stageEndsRequest,
  stageLineOf,
  stagePartidasOf,
  stageProgressRequest,
  stageStepOf,
  withLandedEnds,
  withQueuedStageWrites,
  workStagesOf,
  workStagesRequest,
  type SiteStage,
} from './stageEnds.js';

const PORTAL = {
  etapas: [
    {
      etapaId: 'a'.repeat(24),
      nombre: 'Etapa 1',
      largoM: 812.4,
      anchoM: 7.2,
      m2: 5849.28,
      inicio: { lat: -11.5455, lng: -77.1844 },
      fin: { lat: -11.5483, lng: -77.1907 },
      partidas: [
        { partidaId: 'p1', nombre: 'Imprimación asfáltica MC-30', porcentaje: 50, m2: 2924.6 },
        { partidaId: 'p2', nombre: 'Carpeta e=2"', porcentaje: 0, m2: 0 },
      ],
    },
  ],
  sinTrazar: [{ etapaId: 'b'.repeat(24), nombre: 'Etapa 2', inicio: { lat: -11.549, lng: -77.1905, accuracyM: 6, source: 'gps' } }, { etapaId: 'c'.repeat(24), nombre: 'Etapa 3' }],
};

const list = workStagesOf(PORTAL);
const [first, second, third] = list.stages as [SiteStage, SiteStage, SiteStage];

describe('workStagesOf', () => {
  it('reads the drawn stages and those still waiting for an end, in order', () => {
    expect(list.stages.map((stage) => stage.name)).toEqual(['Etapa 1', 'Etapa 2', 'Etapa 3']);
    expect(first).toMatchObject({ id: 'a'.repeat(24), drawn: true, lengthM: 812.4, widthM: 7.2, start: { lat: -11.5455, lng: -77.1844, accuracyM: null } });
    expect(first.partidas).toEqual([{ partidaId: 'p1', name: 'Imprimación asfáltica MC-30', pct: 50 }, { partidaId: 'p2', name: 'Carpeta e=2"', pct: 0 }]);
    expect(second).toMatchObject({ drawn: false, start: { lat: -11.549, lng: -77.1905, accuracyM: 6 }, end: null, lengthM: null });
    expect(third).toMatchObject({ drawn: false, start: null, end: null });
  });

  it('takes the answer wrapped once more by the door, and nothing as no stages', () => {
    expect(workStagesOf({ data: PORTAL }).stages).toHaveLength(3);
    expect(workStagesOf(null).stages).toEqual([]);
    expect(workStagesOf({ etapas: [{ nombre: 'sin id' }, 'x'] }).stages).toEqual([]);
  });

  it('drops a point off the map', () => {
    expect(workStagesOf({ sinTrazar: [{ etapaId: 'd', nombre: 'E', inicio: { lat: 120, lng: 0 } }] }).stages[0]!.start).toBeNull();
  });
});

describe('stageStepOf: one thing at a time', () => {
  it('asks for the start, then the end, then the progress', () => {
    expect(stageStepOf(third)).toBe('start');
    expect(stageStepOf(second)).toBe('end');
    expect(stageStepOf(first)).toBe('progress');
  });

  it('waits for the signal when both ends are on the phone but Portal has not drawn it', () => {
    expect(stageStepOf({ ...second, end: { lat: -11.55, lng: -77.19, accuracyM: 5 } })).toBe('waiting');
  });
});

describe('progressProblemOf', () => {
  it('says the width is missing before Portal refuses the share (no m² without it)', () => {
    expect(progressProblemOf(first)).toBeNull();
    expect(progressProblemOf({ ...first, widthM: null })).toBe('Falta el ancho de la vía de la etapa: la oficina lo pone en Portal.');
    expect(progressProblemOf({ ...first, partidas: [] })).toBe('El servicio no tiene partidas de m² para marcar.');
  });
});

describe('nextStageName', () => {
  it('numbers after the highest «Etapa N»', () => {
    expect(nextStageName(list.stages)).toBe('Etapa 4');
    expect(nextStageName([{ ...first, name: 'Tramo norte' }])).toBe('Etapa 2');
    expect(nextStageName([])).toBe('Etapa 1');
  });
});

describe('the phone fix', () => {
  it('says where the phone is with its margin', () => {
    expect(fixLineOf(null)).toBe('Buscando tu ubicación…');
    expect(fixLineOf({ lat: 1, lng: 2, accuracyM: 6.4 })).toBe('Tu ubicación ±6 m');
    expect(fixLineOf({ lat: 1, lng: 2, accuracyM: null })).toBe('Tu ubicación');
  });

  it('warns on a weak fix and refuses what Portal would refuse', () => {
    expect(fixProblemOf(null)).toBe('Espera a que el teléfono encuentre tu ubicación.');
    expect(fixProblemOf({ lat: 1, lng: 2, accuracyM: 12 })).toBeNull();
    expect(fixProblemOf({ lat: 1, lng: 2, accuracyM: 80 })).toBeNull();
    expect(fixProblemOf({ lat: 1, lng: 2, accuracyM: 900 })).toBe('La señal del GPS es muy débil (±900 m). Sal a cielo abierto y espera unos segundos.');
  });
});

describe('requests', () => {
  const fix = { lat: -11.5455131, lng: -77.184381, accuracyM: 6.4 };
  it('reads the list', () => {
    expect(workStagesRequest()).toMatchObject({ kind: 'work_stages' });
  });

  it('fixes one end of a known stage by its id, and of a new one by its name', () => {
    expect(stageEndsRequest(second, 'end', fix, 'k1')).toMatchObject({ kind: 'work_stage_ends', stage_id: 'b'.repeat(24), name: 'Etapa 2', end: { lat: -11.5455131, lng: -77.184381, precision_m: 6 }, entry_id: 'k1' });
    const fresh = stageEndsRequest({ ...third, id: null, name: 'Etapa 4' }, 'start', { ...fix, accuracyM: null }, 'k2');
    expect(fresh).not.toHaveProperty('stage_id');
    expect(fresh).toMatchObject({ name: 'Etapa 4', start: { lat: -11.5455131, lng: -77.184381 } });
    expect(fresh.start).not.toHaveProperty('precision_m');
  });

  it('marks a share of a partida with the Lima day of the tap', () => {
    const request = stageProgressRequest(first, 'p1', 75, new Date('2026-12-23T03:30:00Z'), 'k3');
    expect(request).toMatchObject({ kind: 'work_stage_progress', stage_id: 'a'.repeat(24), partida_id: 'p1', pct: 75, date: '2026-12-22', entry_id: 'k3' });
  });

  it('offers a quarter at a time, the whole stage last', () => {
    expect(STAGE_AMOUNTS.map((one) => one.label)).toEqual(['25 %', '50 %', '75 %', 'Toda la etapa']);
  });
});

describe('withQueuedStageWrites: what waits on the phone shows at once', () => {
  const fix = { lat: -11.55, lng: -77.19, accuracyM: 5 };
  it('puts a queued end on its stage', () => {
    const next = withQueuedStageWrites(list, [stageEndsRequest(second, 'end', fix, 'k')]);
    expect(next.stages[1]).toMatchObject({ end: { lat: -11.55, lng: -77.19, accuracyM: 5 }, pending: true });
    expect(stageStepOf(next.stages[1]!)).toBe('waiting');
  });

  it('adds a stage born without signal, found again by its name', () => {
    const born = stageEndsRequest({ ...third, id: null, name: 'Etapa 4', start: null }, 'start', fix, 'k');
    const next = withQueuedStageWrites(list, [born, stageEndsRequest({ ...third, id: null, name: 'Etapa 4' }, 'end', fix, 'k2')]);
    expect(next.stages).toHaveLength(4);
    expect(next.stages[3]).toMatchObject({ id: null, name: 'Etapa 4', pending: true });
    expect(next.stages[3]!.end).not.toBeNull();
  });

  it('replaces a partida share, never adds to it', () => {
    const next = withQueuedStageWrites(list, [stageProgressRequest(first, 'p1', 100, new Date(), 'k')]);
    expect(next.stages[0]!.partidas[0]).toEqual({ partidaId: 'p1', name: 'Imprimación asfáltica MC-30', pct: 100, pending: true });
  });
});

describe('withLandedEnds: an end Portal kept but does not list yet', () => {
  const fix = { lat: -11.55, lng: -77.19, accuracyM: 5 };
  it('keeps the start of a stage still waiting for its end, so the screen asks for the end', () => {
    const next = withLandedEnds(list, [stageEndsRequest(third, 'start', fix, 'k')]);
    expect(next.stages[2]).toMatchObject({ start: { lat: -11.55, lng: -77.19, accuracyM: 5 } });
    expect(next.stages[2]).not.toHaveProperty('pending');
    expect(stageStepOf(next.stages[2]!)).toBe('end');
  });

  it('never overrides what Portal says nor touches a drawn stage', () => {
    const next = withLandedEnds(list, [stageEndsRequest(second, 'start', fix, 'k'), stageEndsRequest(first, 'end', fix, 'k2')]);
    expect(next.stages[1]!.start).toEqual({ lat: -11.549, lng: -77.1905, accuracyM: 6 });
    expect(next.stages[0]!.end).toEqual(first.end);
  });
});

describe('lines', () => {
  it('says how long it is and how far each partida went', () => {
    expect(stageLineOf(first)).toBe('812 m · Imprimación asfáltica MC-30 50 % · Carpeta e=2" 0 %');
    expect(stageLineOf(second)).toBe('Inicio fijado · falta el fin');
    expect(stageLineOf(third)).toBe('Sin inicio ni fin');
    expect(stageLineOf({ ...second, end: second.start })).toBe('Inicio y fin fijados · se traza con señal');
  });

  it('lists every partida of m² the drawn stages carry', () => {
    expect(stagePartidasOf(list.stages)).toEqual([{ partidaId: 'p1', name: 'Imprimación asfáltica MC-30' }, { partidaId: 'p2', name: 'Carpeta e=2"' }]);
  });
});
