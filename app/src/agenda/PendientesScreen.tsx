import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { ListTodo, RotateCw } from 'lucide-react-native';
import type { Credential } from '../auth/credentialStore';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import type { AgendaEvent, AgendaReminder } from './agendaApi';
import { DetalleDeEvento } from './DetalleDeEvento';
import { FilaDeEvento, FilaDeRecordatorio } from './FilasDePendientes';
import { usePendientes } from './usePendientes';
import { CardRows } from '../ui/CardRows';
import { SECTION_CLASS } from '../ui/oneUi';
import { SectionLabel } from '../ui/SectionLabel';
import { useColores } from '../ui/tema';

/**
 * «Pendientes» (José aprobó el 20/10; antes «Agenda» con dos sub-pestañas):
 * eventos y recordatorios en UNA línea por cuándo tocan —Vencidos, Hoy,
 * Mañana, Esta semana, Más adelante— incluidos los recordatorios de mis
 * chats. Al final, los míos apagados, para prenderlos.
 */
export function PendientesScreen(props: { credential: Credential; recarga: number; onEditarEvento: (evento: AgendaEvent) => void; onEditarRecordatorio: (recordatorio: AgendaReminder) => void; onCambio?: () => void }) {
  const colores = useColores();
  const { secciones, apagados, eventos, fallo, cargar, prender } = usePendientes(props.credential.jwt, props.recarga, props.onCambio);
  const [refrescando, setRefrescando] = useState(false);
  const [abiertoId, setAbiertoId] = useState<string | null>(null);
  const abierto = eventos.find((evento) => evento.id === abiertoId) ?? null;
  const agenda = agendaPorTelefono();
  const refresco = <RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); void cargar().finally(() => setRefrescando(false)); }} />;

  return (
    <View className="flex-1 bg-background" testID="pantalla-pendientes">
      {fallo ? (
        <Pressable testID="pendientes-error" onPress={() => void cargar()} className="mx-3 mt-3 min-h-[44px] flex-row items-center gap-2 rounded-2xl bg-error/10 px-4 py-3">
          <RotateCw size={16} color={colores.error} />
          <Text className="flex-1 text-[13px] text-error">No se pudo actualizar. Toca para reintentar.</Text>
        </Pressable>
      ) : null}
      {secciones === null ? (
        fallo ? null : (
          <View className="mx-3 mt-10 h-[198px] rounded-[26px] bg-surface" testID="pendientes-cargando" />
        )
      ) : secciones.length === 0 && apagados.length === 0 ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} refreshControl={refresco}>
          <View className="flex-1 items-center justify-center px-8" testID="pendientes-vacio">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <ListTodo size={28} color={colores.primary} />
            </View>
            <Text className="mt-4 text-lg font-semibold text-on-surface">Nada pendiente</Text>
            <Text className="mt-1 text-center text-sm leading-5 text-on-surface-variant">Los eventos y recordatorios de tus chats aparecen aquí, por cuándo tocan.</Text>
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 96 }} refreshControl={refresco}>
          {secciones.map((seccion) => (
            <View key={seccion.clave} testID={`seccion-${seccion.clave}`}>
              <SectionLabel title={`${seccion.titulo} · ${seccion.items.length}`} />
              <View className={SECTION_CLASS}>
                <CardRows>
                  {seccion.items.map((item) =>
                    item.tipo === 'evento' ? (
                      <FilaDeEvento key={`e-${item.id}`} evento={item.evento} onAbrir={() => setAbiertoId(item.id)} />
                    ) : (
                      <FilaDeRecordatorio key={`r-${item.id}`} recordatorio={item.recordatorio} cuando={item.cuando} agenda={agenda} vencido={seccion.clave === 'vencidos'} onEditar={() => props.onEditarRecordatorio(item.recordatorio)} />
                    )
                  )}
                </CardRows>
              </View>
            </View>
          ))}
          {apagados.length ? (
            <View testID="seccion-apagados">
              <SectionLabel title={`Apagados · ${apagados.length}`} />
              <View className={SECTION_CLASS}>
                <CardRows>
                  {apagados.map((recordatorio) => (
                    <FilaDeRecordatorio key={recordatorio._id} recordatorio={recordatorio} cuando={new Date(recordatorio.startsAt)} agenda={agenda} onEditar={() => props.onEditarRecordatorio(recordatorio)} onPrender={(activo) => void prender(recordatorio, activo)} />
                  ))}
                </CardRows>
              </View>
            </View>
          ) : null}
        </ScrollView>
      )}
      <DetalleDeEvento
        evento={abierto}
        credential={props.credential}
        onCerrar={() => setAbiertoId(null)}
        onEditar={(evento) => {
          setAbiertoId(null);
          props.onEditarEvento(evento);
        }}
        onInvitados={() => void cargar()}
      />
    </View>
  );
}
