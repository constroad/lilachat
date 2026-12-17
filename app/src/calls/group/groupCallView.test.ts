import { describe, expect, it } from 'vitest';
import { callStageOf, groupCallCaption, ringText, tilesOf, groupNoticeStep } from './groupCallView';

/** Pending 56 (José, 29/10): group calls. */
describe('ringText', () => {
  it('names who started it and whether it is video; a missing name or group still reads well', () => {
    expect(ringText({ chatId: 'g', from: 'a', fromName: 'Ana', video: true }, 'Obra km 12')).toEqual({ title: 'Obra km 12', subtitle: 'Ana inició una videollamada grupal' });
    expect(ringText({ chatId: 'g', from: 'a', fromName: null, video: false }, '')).toEqual({ title: 'Grupo', subtitle: 'Alguien inició una llamada grupal' });
  });
});

describe('tilesOf', () => {
  it('puts me first and the others in the order they joined, with or without media yet', () => {
    // Arrange
    const streams = new Map([['b', 'stream-b']]);
    // Act
    const tiles = tilesOf({ me: 'c', myStream: 'mine', participants: ['a', 'b', 'c'], streams, nameOf: (userId) => `N-${userId}` });
    // Assert
    expect(tiles).toEqual([
      { key: 'c', name: 'Tú', stream: 'mine', mine: true },
      { key: 'a', name: 'N-a', stream: null, mine: false },
      { key: 'b', name: 'N-b', stream: 'stream-b', mine: false },
    ]);
  });
});

describe('callStageOf (prototype, José 16/12)', () => {
  const tiles = tilesOf({ me: 'c', myStream: null, participants: ['a', 'c'], streams: new Map<string, null>(), nameOf: (userId) => userId });

  it('the others fill the screen and I go small over them', () => {
    const { grid, self } = callStageOf(tiles);
    expect(grid.map((tile) => tile.key)).toEqual(['a']);
    expect(self?.key).toBe('c');
  });

  it('alone in the room, I am the one on screen', () => {
    const { grid, self } = callStageOf(tiles.slice(0, 1));
    expect(grid.map((tile) => tile.key)).toEqual(['c']);
    expect(self).toBeNull();
  });
});

describe('groupCallCaption', () => {
  it('says how many and the time, or that it is still connecting', () => {
    expect(groupCallCaption(1, null)).toBe('1 persona · Conectando…');
    expect(groupCallCaption(3, 252)).toBe('3 personas · 04:12');
  });
});

describe('a tap on a call notice', () => {
  it('of a group: answer, show, ignore or leave its call', () => {
    const step = (accion: string) => groupNoticeStep({ chatId: 'group:g1', accion });
    expect(step('contestar')).toEqual({ chatId: 'g1', action: 'answer' });
    expect(step('abrir')).toEqual({ chatId: 'g1', action: 'show' });
    expect(step('rechazar')).toEqual({ chatId: 'g1', action: 'ignore' });
    expect(step('colgar')).toEqual({ chatId: 'g1', action: 'leave' });
    // «answering» comes right before «contestar»: nothing to do yet.
    expect(step('answering')).toEqual({ chatId: 'g1', action: 'none' });
  });

  it('of a 1:1 call is not ours', () => expect(groupNoticeStep({ chatId: 'c1', accion: 'contestar' })).toBeNull());
});
