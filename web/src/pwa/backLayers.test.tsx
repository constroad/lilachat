import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useState, type ReactNode } from 'react';
import { goToChat, goToList, putListUnder } from './backLayers';
import { useBackCloses } from './useBackCloses';

/** José 17/12: «ingreso a un hilo, doy atrás y en lugar de volver al chat se sale y vuelve al home». */
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
const tick = () => wait(160);
const back = async () => {
  history.back();
  // React puts on screen what changed inside an `act` only when it ends.
  await wait(40);
  await tick();
};

describe("the phone's Back", () => {
  let start: number;
  beforeEach(() => {
    window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia;
    history.pushState(null, '', '/');
    history.pushState(null, '', '/c/one');
    start = history.length;
  });
  // What the test left open gives its entries back before the next one starts.
  afterEach(async () => {
    cleanup();
    await tick();
  });

  /** A chat with a thread, and a dialog and a menu over the thread. */
  function mount() {
    const api = {} as { set: (next: Partial<Record<'thread' | 'dialog' | 'menu', boolean>>) => void };
    let seen = {} as Record<string, boolean>;
    const Layer = ({ onClose }: { onClose: () => void }) => {
      useBackCloses(true, onClose);
      return null;
    };
    function Chat() {
      const [open, setOpen] = useState<Record<string, boolean>>({});
      seen = open;
      api.set = (next) => setOpen((now) => ({ ...now, ...next }));
      return <>{['thread', 'dialog', 'menu'].map((name) => (open[name] ? <Layer key={name} onClose={() => api.set({ [name]: false })} /> : null))}</>;
    }
    render(<Chat />);
    const open = async (next: Parameters<typeof api.set>[0]) => {
      act(() => api.set(next));
      await tick();
    };
    const close = (name: 'menu') => api.set({ [name]: false });
    return { open, close, shown: () => Object.keys(seen).filter((name) => seen[name]) };
  }

  it('closes the thread and stays in the chat; the next one leaves the chat', async () => {
    const chat = mount();
    await chat.open({ thread: true });
    await back();
    expect([chat.shown(), location.pathname]).toEqual([[], '/c/one']);
    await back();
    expect(location.pathname).toBe('/');
  });

  it('one at a time, from the top: the dialog, then the thread', async () => {
    const chat = mount();
    await chat.open({ thread: true });
    await chat.open({ dialog: true });
    await back();
    expect([chat.shown(), location.pathname]).toEqual([['thread'], '/c/one']);
    await back();
    expect([chat.shown(), location.pathname]).toEqual([[], '/c/one']);
  });

  it('closed with its X leaves no entry behind: Back leaves the chat at once', async () => {
    const chat = mount();
    await chat.open({ thread: true, dialog: true });
    await chat.open({ thread: false, dialog: false });
    await back();
    expect(location.pathname).toBe('/');
  });

  it('a menu that opens a dialog takes one entry, not two', async () => {
    const chat = mount();
    await chat.open({ menu: true });
    await chat.open({ menu: false, dialog: true });
    expect(history.length).toBe(start + 1);
    await back();
    expect([chat.shown(), location.pathname]).toEqual([[], '/c/one']);
  });

  it('going to another chat from a dialog: Back returns to the chat it was opened from', async () => {
    const chat = mount();
    await chat.open({ dialog: true });
    act(() => goToChat('/c/two', false));
    await chat.open({ dialog: false });
    expect(location.pathname).toBe('/c/two');
    await back();
    expect([chat.shown(), location.pathname]).toEqual([[], '/c/one']);
  });

  it('a folder inside a folder has an entry each from the start, and Back leaves one at a time', async () => {
    const seen: number[] = [];
    function Drive() {
      const [depth, setDepth] = useState(2);
      useBackCloses(depth, () => {
        seen.push(depth);
        setDepth(depth - 1);
      });
      return null;
    }
    render(<Drive />);
    await tick();
    expect(history.length).toBe(start + 2);
    await back();
    await back();
    expect([seen, location.pathname]).toEqual([[2, 1], '/c/one']);
    await back();
    expect(location.pathname).toBe('/');
  });

  it('a screen that opens with its dialog already up: the dialog goes first', async () => {
    const closed: string[] = [];
    const Layer = ({ name, children }: { name: string; children?: ReactNode }) => {
      const [open, setOpen] = useState(true);
      useBackCloses(open, () => {
        closed.push(name);
        setOpen(false);
      });
      return <>{children}</>;
    };
    render(<Layer name="screen"><Layer name="dialog" /></Layer>);
    await tick();
    await back();
    expect(closed).toEqual(['dialog']);
  });

  it("the chat's arrow goes back to the list it was opened from, and Back there does not open it again", async () => {
    history.pushState(null, '', '/before');
    history.pushState(null, '', '/');
    goToChat('/c/three', true);
    goToChat('/c/four', false);
    goToList('/');
    await tick();
    expect(location.pathname).toBe('/');
    await back();
    expect(location.pathname).toBe('/before');
  });

  it('a chat opened by a notice has the list under it', async () => {
    putListUnder('/');
    expect(location.pathname).toBe('/c/one');
    await back();
    expect(location.pathname).toBe('/');
  });

  it('another chat opened while a menu was still closing: it stays open', async () => {
    const chat = mount();
    await chat.open({ menu: true });
    act(() => chat.close('menu'));
    await wait(2);
    act(() => goToChat('/c/two', false));
    await tick();
    expect(location.pathname).toBe('/c/two');
  });

  it('a computer keeps the history as it was', async () => {
    window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
    const chat = mount();
    await chat.open({ thread: true });
    expect(history.length).toBe(start);
  });
});
