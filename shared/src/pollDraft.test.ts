import { describe, expect, it } from 'vitest';
import { changePollDraft, emptyPollDraft, pollBody, pollPeopleLabel, type PollDraftChange } from './pollDraft.js';

const after = (...changes: PollDraftChange[]) => changes.reduce(changePollDraft, emptyPollDraft());
const ana = { id: 'a', name: 'Ana Torres', phone: '900000002' };
const beto = { id: 'b', phone: '900000003' };

describe('changePollDraft', () => {
  it('starts with two empty options, and never has fewer', () => {
    const draft = after({ remove: 'option', key: 0 });
    expect(draft.options.map((option) => option.text)).toEqual(['', '']);
  });

  it('takes one out of the middle without moving the others', () => {
    const draft = after({ add: 'option' }, { set: 'option', key: 0, text: 'Lunes' }, { set: 'option', key: 2, text: 'Jueves' }, { remove: 'option', key: 1 }, { add: 'option' });
    expect(draft.options).toEqual([{ key: 0, text: 'Lunes' }, { key: 2, text: 'Jueves' }, { key: 3, text: '' }]);
  });

  it('a person goes in and out', () => {
    expect(after({ toggle: ana }, { toggle: beto }, { toggle: ana }).people).toEqual([beto]);
  });
});

describe('pollBody', () => {
  it('trims, leaves the empty ones out and carries both switches', () => {
    const draft = after({ set: 'question', text: ' ¿Cuándo? ' }, { set: 'option', key: 0, text: ' Lunes ' }, { set: 'anonymous', on: true });
    expect(pollBody(draft, 'c1')).toEqual({ chatId: 'c1', question: '¿Cuándo?', options: ['Lunes'], allowMultiple: false, anonymous: true });
  });
});

describe('pollPeopleLabel', () => {
  it('names the first one and counts the rest', () => {
    expect(pollPeopleLabel([])).toBe('');
    expect(pollPeopleLabel([beto])).toBe('900000003');
    expect(pollPeopleLabel([ana, beto])).toBe('Ana Torres y 1 más');
  });
});
