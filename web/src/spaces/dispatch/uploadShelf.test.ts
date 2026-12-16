import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { BaseLocal } from '../../local/baseLocal';
import { shelfOfBase } from './uploadShelf';

const DAY = 24 * 60 * 60_000;

describe('the photos of a load still in the browser', () => {
  it('come back for their own space until they are dropped; the old ones are deleted', async () => {
    const base = new BaseLocal('lilachat-u1', { indexedDB: new IDBFactory(), IDBKeyRange });
    const shelf = shelfOfBase(base);
    const entry = (id: string, over = {}) => ({ id, spaceId: 's', dispatchId: 'd', thermometer: false, keptAt: Date.now(), source: { file: new File(['x'], 'a.jpg', { type: 'image/jpeg' }) }, ...over });
    await shelf.keep(entry('a'));
    await shelf.keep(entry('other', { spaceId: 'x' }));
    await shelf.keep(entry('old', { keptAt: Date.now() - 8 * DAY }));
    await base.meta.put({ clave: 'something-else', valor: 1 });
    expect((await shelf.waiting('s')).map((one) => one.id)).toEqual(['a']);
    await shelf.drop('a');
    expect(await shelf.waiting('s')).toEqual([]);
    expect((await base.meta.toArray()).map((row) => row.clave).sort()).toEqual(['dispatch-upload:other', 'something-else']);
  });
});
