import { useState } from 'react';
import { View } from 'react-native';
import { Interruptor } from '../ui/Interruptor';
import { Bell, BellOff, Lock } from 'lucide-react-native';
import { NOTIFICATION_LEVEL_TEXT, leaveLabel } from '@lilachat/shared';
import { ActionCard } from './ActionCard';
import { DisappearingRow } from './DisappearingRow';
import { ExportChatRow } from './ExportChatRow';
import type { ChatTools } from './disappearSetting';
export { chatToolsOf } from './disappearSetting';
import { NotificationLevelSheet } from './NotificationLevelSheet';
import type { MuteSetting } from './useMuteSetting';
import { FilaDeAjuste, GrupoDeAjustes } from '../ui/FilaDeAjuste';
import { SectionLabel } from '../ui/SectionLabel';

/**
 * El bloque de ajustes del detalle: silenciar, cómo está cifrado y salir del
 * grupo, en listas agrupadas como Ajustes (FL13).
 *
 * Está aparte de la pantalla porque no comparte nada con ella salvo lo que
 * recibe: son tres filas y una decisión de copy. Lo que NO es cosmético es el
 * texto del cifrado — dice cómo es de verdad, no como nos gustaría.
 */
export function AjustesDelChat({
  esGrupo,
  canal,
  cifrado,
  mute,
  tools,
  accionando,
  onSalir,
}: {
  esGrupo: boolean;
  canal: boolean;
  cifrado: boolean;
  /** E3b: a group chooses everything / only mentions / nothing; a 1:1 keeps the switch. */
  mute: MuteSetting;
  /** R31/10-B6/B7: «Mensajes temporales» and «Exportar chat»; none where the chat cannot have them. */
  tools?: ChatTools;
  accionando: boolean;
  onSalir: () => Promise<void> | void;
}) {
  const [choosing, setChoosing] = useState(false);
  const { level, silenced, endText, choose } = mute;
  return (
    <>
      <SectionLabel title="Ajustes del chat" />
      <View className="mx-3">
        <GrupoDeAjustes>
          {esGrupo ? (
            <FilaDeAjuste testID="btn-avisos" icono={silenced ? BellOff : Bell} titulo="Avisos" detalle={endText ? `${NOTIFICATION_LEVEL_TEXT[level].title} · ${endText}` : NOTIFICATION_LEVEL_TEXT[level].title} onPress={() => setChoosing(true)} />
          ) : (
            <FilaDeAjuste
              icono={BellOff}
              titulo="Silenciar notificaciones"
              detalle={silenced ? `No te avisamos de este chat${endText ? ` ${endText}` : ''}` : 'Te avisamos de cada mensaje'}
              derecha={<Interruptor testID="sw-silenciar" value={silenced} onValueChange={(value) => choose(value ? 'menciones' : 'todo')} />}
            />
          )}
          {tools?.disappear ? <DisappearingRow {...tools.disappear} /> : null}
          {tools?.exportChat ? <ExportChatRow {...tools.exportChat} /> : null}
          {/* El cifrado se DICE como es, no como nos gustaría. Solo los chats
              secretos son de punta a punta; en los demás el servidor guarda
              el texto, y decir otra cosa acá sería mentir sobre privacidad. */}
          <FilaDeAjuste
            icono={Lock}
            titulo={cifrado ? 'Chat secreto' : 'Chat normal'}
            detalle={
              cifrado
                ? 'Cifrado de punta a punta. El servidor no puede leerlo.'
                : 'El servidor guarda los mensajes para sincronizarlos entre tus dispositivos.'
            }
          />
        </GrupoDeAjustes>
      </View>
      {/* «Reportar» se fue (FL13): estaba deshabilitado y no hay a dónde
          mandar el reporte. Un botón que no hace nada enseña que la app no
          responde (la misma regla de la cámara apagada de FL3). */}
      {esGrupo ? <ActionCard testID="btn-salir-grupo" label={leaveLabel(canal)} danger disabled={accionando} onPress={() => void onSalir()} /> : null}
      <NotificationLevelSheet
        visible={choosing}
        level={level}
        onChoose={(next) => {
          setChoosing(false);
          choose(next);
        }}
        onClose={() => setChoosing(false)}
      />
    </>
  );
}
