// @vitest-environment jsdom
import { act, renderHook } from '../../../../node_modules/@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandOutcome, FormField, FormSubmitReply } from '@lilachat/shared';

// The app carries React 19 and no DOM renderer: its hooks run on the web's React, which is the one the renderer uses.
vi.mock('react', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(import.meta.url)('../../../../node_modules/react/index.js');
});
vi.mock('react-native', () => ({ Keyboard: { dismiss: () => undefined } }));
vi.mock('../socketClient', () => ({ connectSocket: () => ({ on: () => undefined, off: () => undefined }) }));
const submitAppForm = vi.fn<(jwt: string, scope: unknown, commandId: string, values: unknown) => Promise<FormSubmitReply>>();
vi.mock('./commandsApi', () => ({ runShortcut: vi.fn(), previewAppForm: vi.fn(), refreshAppForm: vi.fn(), submitAppForm, uploadFormPhoto: vi.fn(), readFormPlace: vi.fn() }));
// A form the phone keeps has its own key and its own tests (`offline/`).
vi.mock('./offline/formDeskStore', () => ({ formDesk: { handles: () => false, close: async () => undefined } }));
const { useAppAnswers } = await import('./useAppAnswers');
const { useAppFormState } = await import('./useAppFormState');

/**
 * Portal and Inframaq save once per `command_id` (Portal 16/12, «Cubicar
 * volquete»): a send that repeats has to carry the same one, or a truck is
 * measured twice.
 */
const form = { id: 'cubicar', title: 'Cubicar volquete', schema: { type: 'object', properties: {} } };
const opened = { commandId: 'form-1', appId: 'a1', appName: 'Portal', outcome: 'form', response: { responseType: 'form', form } } as unknown as CommandOutcome;
const noFields: FormField[] = [];
const signing = { placeholders: (values: Record<string, unknown>) => values, prepare: async (values: Record<string, unknown>) => ({ values }) };

/** The form open in the ⚡ of a space, with the sheet's own state on it. */
async function openTheForm() {
  const hook = renderHook(() => {
    const answers = useAppAnswers({ jwt: 'jwt', scope: { workspaceId: 'w1' } });
    const state = useAppFormState({ fields: noFields, signing, onSubmit: (values) => answers.submitForm(answers.openForm!, values), reveal: () => undefined });
    return { answers, state };
  });
  await act(async () => void (await hook.result.current.answers.track({ appName: 'Portal', command: '', action: 'Cubicar volquete' }, async () => ({ ok: true, data: opened }))));
  return hook;
}
const sentIds = () => submitAppForm.mock.calls.map(([, , commandId]) => commandId);

describe('sending the same form again keeps its command_id', () => {
  beforeEach(() => submitAppForm.mockReset());

  it('two taps before the button turns off', async () => {
    const hook = await openTheForm();
    submitAppForm.mockResolvedValue({ ok: true, outcome: { ...opened, outcome: 'posted' } as CommandOutcome });
    await act(async () => void (await Promise.all([hook.result.current.state.send(), hook.result.current.state.send()])));
    expect(new Set(sentIds())).toEqual(new Set(['form-1']));
  });

  it('a retry after the send failed for lack of signal', async () => {
    const hook = await openTheForm();
    submitAppForm.mockResolvedValueOnce({ ok: false, message: 'Sin conexión.' }).mockResolvedValueOnce({ ok: true, outcome: { ...opened, outcome: 'posted' } as CommandOutcome });
    await act(async () => hook.result.current.state.send());
    expect(hook.result.current.state.message).toBe('Sin conexión.');
    await act(async () => hook.result.current.state.send());
    expect(sentIds()).toEqual(['form-1', 'form-1']);
    expect(hook.result.current.answers.openForm).toBeNull();
  });
});
