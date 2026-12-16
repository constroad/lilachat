import { describe, expect, it } from 'vitest';
import { draftTaskHint, editDraftTask, removeDraftTask } from './checklistDraft.js';

describe('the tasks of a new checklist', () => {
  it('writing in the last one opens another', () => {
    expect(editDraftTask(['Encofrado', ''], 1, 'Vaciado', 30)).toEqual(['Encofrado', 'Vaciado', '']);
  });
  it('writing in another one, or clearing it, opens nothing', () => {
    expect(editDraftTask(['', ''], 0, 'Encofrado', 30)).toEqual(['Encofrado', '']);
    expect(editDraftTask(['Encofrado', ''], 0, '', 30)).toEqual(['', '']);
  });
  it('with the checklist full there is no room for another', () => {
    expect(editDraftTask(['a', ''], 1, 'b', 2)).toEqual(['a', 'b']);
  });
  it('removing one always leaves where to write', () => {
    expect(removeDraftTask(['a', 'b', ''], 0)).toEqual(['b', '']);
    expect(removeDraftTask(['a', 'b'], 1)).toEqual(['a', '']);
    expect(removeDraftTask(['a'], 0)).toEqual(['']);
  });
  it('the last empty one invites to add', () => {
    expect([0, 1, 2].map((index) => draftTaskHint(index, 3))).toEqual(['Tarea 1', 'Tarea 2', 'Agregar tarea']);
  });
});
