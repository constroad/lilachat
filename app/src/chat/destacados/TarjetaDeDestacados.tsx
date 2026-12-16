import { useState } from 'react';
import { View } from 'react-native';
import { Star } from 'lucide-react-native';
import { FilaDeAjuste, GrupoDeAjustes } from '../../ui/FilaDeAjuste';
import { ListaDeDestacados } from './ListaDeDestacados';

/** «Mensajes destacados» en la info del chat (20/10): cuántos, y la lista de ese chat. */
export function TarjetaDeDestacados(props: { chatId: string; jwt: string; yo: string; cuantos: number; onIr: (seq: number) => void }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <View className="mx-3 mt-3">
        <GrupoDeAjustes>
          <FilaDeAjuste testID="tarjeta-destacados" icono={Star} titulo="Mensajes destacados" valor={String(props.cuantos)} onPress={() => setAbierta(true)} />
        </GrupoDeAjustes>
      </View>
      <ListaDeDestacados visible={abierta} jwt={props.jwt} yo={props.yo} chatId={props.chatId} onIr={(destacado) => props.onIr(destacado.seq)} onCerrar={() => setAbierta(false)} />
    </>
  );
}
