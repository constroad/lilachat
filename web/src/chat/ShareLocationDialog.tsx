import { useRef, useState } from 'react';
import { accuracyLabel, type SharedLocation } from '@lilachat/shared';
import { api } from '../api';
import { Cta } from '../ui/form/FormActions';
import { FormError } from '../ui/form/FormCard';
import { Overlay } from '../ui/Overlay';
import { TileMapWeb } from './TileMapWeb';
import { useBrowserPlace, type BrowserPlace } from './useBrowserPlace';

/** Wider than any phone's sheet: the frame cuts both sides alike. */
const MAP = { width: 560, height: 200 };

const WAITING: Record<Exclude<BrowserPlace['state'], 'ready'>, string> = {
  locating: 'Buscando tu ubicación…',
  denied: 'Permite la ubicación de esta página en el navegador y vuelve a intentarlo.',
  error: 'No se pudo obtener tu ubicación. Revisa que la ubicación del dispositivo esté encendida.',
};

/**
 * «Ubicación» of the web's «+» (José 17/12: the installed web fell behind the APK): where this device is,
 * on a map, and «Enviar ubicación». In real time is only the phone's app, which keeps sending it closed.
 */
export function ShareLocationDialog({ jwt, chatId, onClose }: { jwt: string; chatId: string; onClose: () => void }) {
  const { place, retry } = useBrowserPlace();
  const { send, sending, error } = useSendLocation({ jwt, chatId, onSent: onClose });
  const ready = place.state === 'ready' ? place.location : null;
  return (
    <Overlay look="sheet" title="Enviar ubicación" onClose={onClose}>
      <div className="overflow-hidden rounded-[22px] bg-surface">
        {ready ? (
          <div data-testid="mapa-ubicacion-actual"><TileMapWeb location={ready} {...MAP} /></div>
        ) : null}
        <p data-testid="estado-ubicacion" role="status" className={`px-4 text-[14px] leading-5 ${ready ? 'py-3' : 'py-10 text-center text-on-surface-variant'}`}>
          {ready ? <><b>Tu ubicación actual</b><span className="block text-[12px] text-on-surface-variant">{accuracyLabel(ready.accuracy)}</span></> : WAITING[place.state as keyof typeof WAITING]}
        </p>
      </div>
      <FormError testId="error-ubicacion" text={error} centered />
      {place.state === 'denied' || place.state === 'error' ? (
        <Cta testId="btn-reintentar-ubicacion" className="mt-3" onClick={retry}>Reintentar</Cta>
      ) : (
        <Cta testId="btn-enviar-ubicacion" className="mt-3" disabled={!ready} busy={sending} onClick={() => ready && void send(ready)}>{sending ? 'Enviando…' : 'Enviar ubicación'}</Cta>
      )}
    </Overlay>
  );
}

/** The same key on a retry: a lost answer does not send the place twice. */
function useSendLocation(params: { jwt: string; chatId: string; onSent: () => void }) {
  const clientKey = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const send = async (location: SharedLocation) => {
    setSending(true);
    setError('');
    const sent = await api(`/chats/${params.chatId}/locations`, { jwt: params.jwt, body: { ...location, clientKey: clientKey.current } });
    setSending(false);
    if (sent.ok) params.onSent();
    else setError(sent.message);
  };
  return { send, sending, error };
}
