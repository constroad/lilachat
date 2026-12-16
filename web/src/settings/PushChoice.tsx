import { useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { disablePush, enablePush, pushState } from '../push';
import { SettingsRow } from '../ui/SettingsRow';

/** This browser's notices: on or off, saying why when the browser refuses. */
export function PushChoice(props: { jwt: string; onNotice: (text: string) => void }) {
  const [push, setPush] = useState(pushState);
  const on = push === 'encendido';
  const toggle = async () => {
    if (on) {
      await disablePush(props.jwt);
      return setPush('apagado');
    }
    const outcome = await enablePush(props.jwt);
    setPush(pushState());
    if (!outcome.ok) props.onNotice(outcome.message ?? 'No se pudieron activar.');
  };
  return <SettingsRow testId="btn-notificaciones" Icon={on ? BellOff : Bell} title={on ? 'Desactivar notificaciones' : 'Activar notificaciones'} onClick={() => void toggle()} />;
}
