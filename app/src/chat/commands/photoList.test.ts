import { describe, expect, it, vi } from 'vitest';
import { PhotoList, photoIdsOf, type PhotoReply } from './photoList';

function held() {
  let settle: (reply: PhotoReply) => void = () => undefined;
  return { upload: () => new Promise<PhotoReply>((resolve) => (settle = resolve)), settle: (reply: PhotoReply) => settle(reply) };
}

describe('several photos of one field, taken in a row (José 17/12)', () => {
  it('each is drawn at once and the form carries the ids in the order taken, whichever lands first', async () => {
    const changed = vi.fn();
    const list = new PhotoList([], changed);
    const [first, second] = [held(), held()];
    const receipts = [list.add('file://a', first.upload, vi.fn()), list.add('file://b', second.upload, vi.fn())];
    expect([list.photos.map((one) => one.uri), photoIdsOf(list.photos)]).toEqual([['file://a', 'file://b'], undefined]);
    second.settle({ ok: true, fileId: 'b' });
    first.settle({ ok: true, fileId: 'a' });
    expect(await Promise.all(receipts.map((one) => one.sent))).toEqual([true, true]);
    expect(photoIdsOf(list.photos)).toEqual(['a', 'b']);
    expect(changed).toHaveBeenLastCalledWith(list.photos);
  });

  it('one that could not go up leaves the field and says why; one taken back while it went does not return', async () => {
    const refused = vi.fn();
    const list = new PhotoList([{ key: 'kept', uri: 'file://k', fileId: 'kept' }], vi.fn());
    const bad = list.add('file://a', async () => ({ ok: false, message: 'Pesa demasiado' }), refused);
    expect([await bad.sent, refused.mock.calls]).toEqual([false, [['Pesa demasiado']]]);
    const going = held();
    const back = list.add('file://b', going.upload, refused);
    back.remove();
    going.settle({ ok: true, fileId: 'b' });
    expect([await back.sent, photoIdsOf(list.photos)]).toEqual([true, ['kept']]);
  });

  it('an upload that breaks is refused, not left spinning', async () => {
    const refused = vi.fn();
    const list = new PhotoList([], vi.fn());
    expect(await list.add('file://a', () => Promise.reject(new Error('no net')), refused).sent).toBe(false);
    expect([list.photos, refused.mock.calls]).toEqual([[], [['No se pudo subir la foto.']]]);
  });
});
