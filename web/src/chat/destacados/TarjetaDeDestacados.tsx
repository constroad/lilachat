import { useState } from 'react';
import { Star } from 'lucide-react';
import { SettingsCard, SettingsRow } from '../../ui/SettingsRow';
import { ListaDeDestacados } from './ListaDeDestacados';

/** «Mensajes destacados» en la info del chat (20/10): cuántos, y la lista de ese chat. */
export function TarjetaDeDestacados(props: { chatId: string; jwt: string; yo: string; cuantos: number; onIr: (seq: number) => void }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <SettingsCard>
        <SettingsRow testId="tarjeta-destacados" Icon={Star} title="Mensajes destacados" value={String(props.cuantos)} onClick={() => setAbierta(true)} />
      </SettingsCard>
      {abierta ? <ListaDeDestacados jwt={props.jwt} yo={props.yo} chatId={props.chatId} onIr={(destacado) => props.onIr(destacado.seq)} onCerrar={() => setAbierta(false)} /> : null}
    </>
  );
}
