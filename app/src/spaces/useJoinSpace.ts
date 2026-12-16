import { useEffect, useState } from 'react';
import { normalizeJoinCode, type WorkspacePreview } from '@lilachat/shared';
import { joinSpace, leaveSpace, previewSpace } from './spacesApi';

/** A pause after the last key before asking for the preview. */
const PREVIEW_DELAY_MS = 350;

export type JoinRequest = { space: WorkspacePreview; at: string };

/** The code (or the whole link) shows the space before joining; an open one lets in at once, otherwise the request waits for an admin and can be withdrawn. */
export function useJoinSpace(props: { visible: boolean; jwt: string; initialCode?: string | null; onJoined: (spaceId: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<WorkspacePreview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState<JoinRequest | null>(null);
  const code = normalizeJoinCode(text);

  // Mounted behind the screen: each opening starts clean, with the link's code when it came from one.
  useEffect(() => {
    if (!props.visible) return;
    setText(props.initialCode ?? '');
    setPreview(null);
    setError('');
    setRequested(null);
  }, [props.visible, props.initialCode]);

  useEffect(() => {
    setPreview(null);
    if (!code) return undefined;
    let current = true;
    const timer = setTimeout(() => {
      void previewSpace(props.jwt, code).then((response) => {
        if (!current) return;
        if (response.ok) {
          setPreview(response.data);
          setError('');
        } else setError(response.status === 404 ? 'No encontramos un espacio con ese código.' : (response.message ?? 'No se pudo revisar el código.'));
      });
    }, PREVIEW_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [code, props.jwt]);

  const write = (value: string) => {
    setText(value);
    setError('');
  };
  const join = async () => {
    if (!code || !preview || busy) return;
    setBusy(true);
    const response = await joinSpace(props.jwt, code);
    setBusy(false);
    if (!response.ok) return setError(response.message ?? 'No se pudo entrar al espacio.');
    if (response.data.status === 'active') return props.onJoined(response.data.workspaceId);
    setRequested({ space: preview, at: new Date().toISOString() });
  };
  const withdraw = async () => {
    if (!requested) return;
    const response = await leaveSpace(props.jwt, requested.space.id);
    if (!response.ok) return setError(response.message ?? 'No se pudo cancelar la solicitud.');
    props.onClose();
  };
  const checking = Boolean(code) && !preview && !error;
  return { text, write, preview, error, busy, checking, requested, join, withdraw };
}

export type JoinForm = ReturnType<typeof useJoinSpace>;
