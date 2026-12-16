import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AlarmClock, CalendarDays, Plus, X, type LucideIcon } from 'lucide-react-native';
import type { Credential } from '../auth/credentialStore';
import type { AgendaEvent, AgendaReminder } from './agendaApi';
import { CreateEventScreen } from './CreateEventScreen';
import { CreateReminderScreen } from './CreateReminderScreen';
import { PendientesScreen } from './PendientesScreen';
import { MyTasksView, useMyTasks } from './MyTasksView';
import { IconTile } from '../ui/IconTile';
import { Segmentado } from '../ui/Segmentado';
import { Sheet } from '../ui/Sheet';
import { useAlVolver } from '../ui/useAlVolver';
import { useColores } from '../ui/tema';

/**
 * «Pendientes» (20/10; antes «Agenda»): la línea de `PendientesScreen` más el
 * botón de crear y sus formularios.
 *
 * Agenda: eventos y avisos en UNA pestaña (pedido de José).
 *
 * Las dos cosas responden a la misma pregunta —«¿qué tengo por delante?»— y
 * tenerlas separadas obligaba a mirar en dos lugares lo que uno piensa junto.
 *
 * El botón de crear ofrece los DOS tipos en vez de adivinar por la vista
 * activa: se crea un recordatorio estando en eventos todo el tiempo.
 *
 * Desde el 17/10/2026 (José: «los sub tabs eventos y avisos tienen el mismo
 * problema»):
 * - **Las dos vistas quedan montadas** y la inactiva se esconde: cambiar de
 *   vista ya no remonta la lista ni muestra el esqueleto.
 * - **Crear y editar viven acá**, no en TabsShell: al guardar se sube
 *   `recarga` y la lista vuelve a pedir conservando lo que muestra. Antes
 *   TabsShell remontaba toda la pestaña con un `key` y volvía el esqueleto.
 */
/** «Mis tareas» (backlog 30) beside the line José approved on 20/10: two views, both mounted. */
type AgendaView = 'agenda' | 'tareas';
type Formulario =
  | { tipo: 'event'; editando?: AgendaEvent }
  | { tipo: 'reminder'; editando?: AgendaReminder }
  | null;

const CREATE_OPTIONS: readonly { tipo: 'event' | 'reminder'; label: string; hint: string; Icon: LucideIcon }[] = [
  { tipo: 'event', label: 'Evento', hint: 'Con invitados y confirmación', Icon: CalendarDays },
  { tipo: 'reminder', label: 'Recordatorio', hint: 'Solo para ti, con repetición', Icon: AlarmClock },
];

export function AgendaScreen({
  credential,
  activa,
  grupos,
  onCambio,
  chatNameOf,
  onOpenTask,
}: {
  credential: Credential;
  activa: boolean;
  /** Algo se creó, se respondió o se recargó: cambia el contador de la pestaña. */
  onCambio?: () => void;
  /** Mis grupos, para que un evento con la misma gente vaya al que ya existe (FL10). */
  grupos?: readonly { id: string; memberIds: readonly string[] }[];
  /** The chat's name as the list shows it, for «Mis tareas». */
  chatNameOf: (chatId: string) => string;
  /** Opens the chat on a task's checklist. */
  onOpenTask: (chatId: string, seq?: number) => void;
}) {
  const colores = useColores();
  const [eligiendo, setEligiendo] = useState(false);
  const [formulario, setFormulario] = useState<Formulario>(null);
  const [recarga, setRecarga] = useState(0);
  const [view, setView] = useState<AgendaView>('agenda');
  const tasks = useMyTasks(credential.jwt, recarga);
  const alGuardar = () => setRecarga((n) => n + 1);
  // Lo creado desde un chat o por otra persona aparece al volver a la pestaña.
  useAlVolver(activa, alGuardar);

  return (
    <View className="flex-1 bg-background" testID="pantalla-agenda">
      <View className="px-3 pt-1">
        <Segmentado
          opciones={[
            { key: 'agenda', etiqueta: 'Agenda', testID: 'vista-agenda' },
            { key: 'tareas', etiqueta: 'Mis tareas', testID: 'vista-mis-tareas', cuenta: tasks.count },
          ]}
          valor={view}
          onCambiar={setView}
        />
      </View>
      <View className={view === 'agenda' ? 'flex-1' : 'hidden'}>
        <PendientesScreen
          credential={credential}
          recarga={recarga}
          onCambio={onCambio}
          onEditarEvento={(editando) => setFormulario({ tipo: 'event', editando })}
          onEditarRecordatorio={(editando) => setFormulario({ tipo: 'reminder', editando })}
        />
      </View>
      <View className={view === 'tareas' ? 'flex-1' : 'hidden'}>
        <MyTasksView jwt={credential.jwt} me={credential.userId} tasks={tasks} chatNameOf={chatNameOf} onOpen={onOpenTask} />
      </View>

      {view === 'agenda' ? (
      <Pressable
        testID="btn-crear-agenda"
        accessibilityLabel="Crear evento o recordatorio"
        onPress={() => setEligiendo(true)}
        className="absolute bottom-5 right-4 h-[62px] w-[62px] items-center justify-center rounded-full bg-badge shadow-lg"
      >
        <Plus size={26} color={colores['on-badge']} />
      </Pressable>
      ) : null}

      <Sheet visible={eligiendo} onClose={() => setEligiendo(false)} testID="hoja-crear-agenda" className="px-4">
        <View className="mb-1 flex-row items-center">
          <Text className="flex-1 text-[18px] font-extrabold text-on-surface">¿Qué quieres crear?</Text>
          <Pressable onPress={() => setEligiendo(false)} accessibilityLabel="Cerrar" className="h-11 w-11 items-center justify-center">
            <X size={20} color={colores['on-surface-variant']} />
          </Pressable>
        </View>
        {CREATE_OPTIONS.map(({ tipo, label, hint, Icon }) => (
          <Pressable
            key={tipo}
            testID={`crear-${tipo}`}
            onPress={() => {
              setEligiendo(false);
              setFormulario({ tipo });
            }}
            className="min-h-[66px] flex-row items-center gap-3 py-2.5"
          >
            <IconTile Icon={Icon} kind={tipo} />
            <View className="min-w-0 flex-1">
              <Text className="text-[16px] font-bold text-on-surface">{label}</Text>
              <Text className="text-[14px] text-on-surface-variant">{hint}</Text>
            </View>
          </Pressable>
        ))}
      </Sheet>

      {formulario?.tipo === 'event' ? (
        <CreateEventScreen
          visible
          credential={credential}
          editando={formulario.editando}
          grupos={grupos}
          onClose={() => setFormulario(null)}
          onCreated={alGuardar}
        />
      ) : formulario?.tipo === 'reminder' ? (
        <CreateReminderScreen
          visible
          credential={credential}
          editando={formulario.editando}
          onClose={() => setFormulario(null)}
          onCreated={alGuardar}
        />
      ) : null}
    </View>
  );
}
