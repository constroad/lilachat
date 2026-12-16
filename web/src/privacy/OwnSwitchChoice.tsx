import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { RowIcon, RowText, SETTINGS_ROW, SETTINGS_SWITCH } from '../ui/SettingsRow';

const headersOf = (jwt: string) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` });

/**
 * A setting of mine that is on or off on the server (`GET`/`PUT {on}` on its
 * route): read once when the panel opens; the switch waits for the server and
 * goes back if it refuses. Read receipts (R31/10) and the notices' preview (B8).
 */
export function OwnSwitchChoice(props: { jwt: string; route: string; icon: LucideIcon; title: string; hint: string; testId: string; onNotice: (text: string) => void }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    void fetch(props.route, { headers: headersOf(props.jwt) })
      .then((response) => (response.ok ? (response.json() as Promise<{ on: boolean }>) : null))
      .then((answer) => setOn(answer?.on ?? true))
      .catch(() => setOn(true));
  }, [props.jwt, props.route]);
  const change = async () => {
    const next = !on;
    setOn(next);
    const saved = await fetch(props.route, { method: 'PUT', headers: headersOf(props.jwt), body: JSON.stringify({ on: next }) }).then((response) => response.ok).catch(() => false);
    if (saved) return;
    setOn(!next);
    props.onNotice('No se pudo guardar. Revisa tu conexión.');
  };
  return (
    <label className={`${SETTINGS_ROW} cursor-pointer`}>
      <RowIcon Icon={props.icon} />
      <RowText title={props.title} detail={props.hint} />
      <input
        type="checkbox"
        role="switch"
        data-testid={props.testId}
        checked={on ?? true}
        disabled={on === null}
        onChange={() => void change()}
        className={SETTINGS_SWITCH}
      />
    </label>
  );
}
