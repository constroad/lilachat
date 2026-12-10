import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { buscarEn, indexarParaBuscar } from '../../contacts/busqueda';
import { useAgendaDelTelefono } from '../../contacts/useAgendaParaInvitar';
import { Avatar } from '../../ui/Avatar';
import { useColores } from '../../ui/tema';
import { useConsultaDiferida } from '../../ui/useConsultaDiferida';
import { DebtScreen } from './DebtScreen';

const AVATAR = 44;

/** Someone from the phone's contacts, read once on entering the app. The debt only keeps the name: they need not be in Lilachat. */
export function PersonPicker(props: { onPick: (name: string) => void; onClose: () => void }) {
  const colors = useColores();
  const book = useAgendaDelTelefono();
  const [query, setQuery] = useState('');
  const settled = useConsultaDiferida(query);
  const indexed = useMemo(() => indexarParaBuscar(book.estado === 'listo' ? book.agenda : []), [book]);
  const found = useMemo(() => buscarEn(indexed, settled), [indexed, settled]);
  const empty = book.estado === 'cargando' ? 'Cargando tus contactos…' : book.estado === 'listo' ? 'Nadie coincide con lo que buscas.' : 'Sin acceso a tus contactos. Escribe el nombre.';
  return (
    <DebtScreen title="Contactos" testID="pantalla-persona-deuda" onBack={props.onClose}>
      <View className="mx-4 mb-2 flex-row items-center gap-2 rounded-card bg-primary/[0.07] px-3">
        <Search size={18} color={colors['on-surface-variant']} />
        <TextInput testID="deuda-buscar-persona" value={query} onChangeText={setQuery} placeholder="Buscar contactos…" placeholderTextColor={colors['on-surface-variant']} className="min-h-[48px] min-w-0 flex-1 text-[15px] text-on-surface" />
      </View>
      <FlatList
        data={found}
        keyExtractor={(one) => one.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text className="px-8 pt-8 text-center text-[15px] text-on-surface-variant">{empty}</Text>}
        renderItem={({ item }) => (
          <Pressable testID={`deuda-persona-${item.id}`} accessibilityRole="button" onPress={() => props.onPick(item.nombre)} android_ripple={{ color: colors.outline }} className="min-h-[64px] flex-row items-center gap-3 px-4 py-2">
            <Avatar nombre={item.nombre} tamano={AVATAR} />
            <View className="min-w-0 flex-1">
              <Text className="text-[15px] font-semibold text-on-surface" numberOfLines={1}>{item.nombre}</Text>
              <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{item.telefono}</Text>
            </View>
          </Pressable>
        )}
      />
    </DebtScreen>
  );
}
