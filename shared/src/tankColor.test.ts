import { describe, expect, it } from 'vitest';
import { validateBotBlocks, BLOCK_LIMITS } from './botBlocks.js';
import { tanksOf } from './plantExtras.js';
import { tankColorOf } from './tankColor.js';

describe('the color of a tank (José 17/12)', () => {
  it('takes the hex the product sends and nothing that could be anything else', () => {
    expect([' #16A34A ', '#2563eb'].map(tankColorOf)).toEqual(['#16a34a', '#2563eb']);
    expect(['red', '#fff', '#2563eb80', 'url(https://x.test/p.png)', 'hsl(var(--sc-accent))', '', 7, null, undefined].map(tankColorOf)).toEqual(Array(9).fill(null));
  });

  it('«Tanques» of Despachos: each one its own; without a color it says so', () => {
    const tanks = tanksOf({ tanques: [{ id: 'a', nombre: 'Gasohol', color: '#16A34A' }, { id: 'b', nombre: 'PEN' }, { id: 'c', nombre: 'Aceite', color: 'azul' }] })!;
    expect(tanks.map((tank) => tank.color)).toEqual(['#16a34a', null, null]);
  });

  it('a card: the tank and the one in its detail keep it; a broken one is dropped and the card stays', () => {
    const tank = { name: 'GASOHOL #2', level: 0.3, value: '42 cm', tone: 'warn', color: '#16A34A' };
    const result = validateBotBlocks([{ type: 'tank', items: [{ ...tank, detail: { title: 'GASOHOL #2', blocks: [{ type: 'tank', items: [tank] }] } }, { ...tank, color: 'verde' }] }], BLOCK_LIMITS.cardBlocks);
    const items = result.ok && result.blocks[0]!.type === 'tank' ? result.blocks[0]!.items : [];
    expect(items[0]).toMatchObject({ color: '#16a34a', tone: 'warn', detail: { blocks: [{ items: [{ color: '#16a34a' }] }] } });
    expect(items[1]).not.toHaveProperty('color');
  });
});
