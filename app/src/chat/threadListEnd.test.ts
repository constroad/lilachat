import { describe, expect, it } from 'vitest';
import { ThreadListEnd } from './threadListEnd';

const VIEWPORT = 600;
const CONTENT = 2000;
const at = (offset: number, content = CONTENT) => ({ offset, viewport: VIEWPORT, content });

describe('ThreadListEnd', () => {
  it('follows the end when the thread opens', () => {
    expect(new ThreadListEnd().follows()).toBe(true);
  });

  it('does not pull the person back while the finger moves the list', () => {
    const end = new ThreadListEnd();
    end.startDrag();
    expect(end.follows()).toBe(false);
  });

  it('stays where the person left it, even a little above the end', () => {
    const end = new ThreadListEnd();
    end.startDrag();
    end.endDrag(at(1340), 0);
    expect(end.follows()).toBe(false);
  });

  it('does not follow during a fling released next to the end', () => {
    const end = new ThreadListEnd();
    end.startDrag();
    end.endDrag(at(1395), -2);
    expect(end.follows()).toBe(false);
    end.endMove(at(700));
    expect(end.follows()).toBe(false);
  });

  it('follows again when the person goes back to the end', () => {
    const end = new ThreadListEnd();
    end.startDrag();
    end.endDrag(at(900), 2);
    end.endMove(at(1399.5));
    expect(end.follows()).toBe(true);
  });

  it('follows a thread shorter than the screen after a drag', () => {
    const end = new ThreadListEnd();
    end.startDrag();
    end.endDrag(at(0, 300), 0);
    expect(end.follows()).toBe(true);
  });

  it('a scroll made by the app does not decide', () => {
    const end = new ThreadListEnd();
    end.endMove(at(200));
    expect(end.follows()).toBe(true);
  });

  it('sticks again when something of mine is sent', () => {
    const end = new ThreadListEnd();
    end.startDrag();
    end.stick();
    expect(end.follows()).toBe(true);
  });
});
