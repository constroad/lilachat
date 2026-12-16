import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { buscarEn, indexarParaBuscar } from '../../contacts/busqueda';
import { useAgendaDelTelefono } from '../../contacts/useAgendaParaInvitar';
import { Avatar } from '../../ui/Avatar';
import { CardSlice } from '../../ui/CardSlice';
import { FormCard, FormRow, FormText } from '../../ui/form/FormCard';
import { PageHeading } from '../../ui/form/FormPage';
import { useConsultaDiferida } from '../../ui/useConsultaDiferida';
import { useMargenes } from '../../ui/useMargenes';
import { DebtListPage, LIST_SIDE } from './DebtListPage';

const AVATAR = 44;

/** Someone from the phone's contacts, read once on entering the app. The debt only keeps the name: they need not be in Lilachat. */
export function PersonPicker(props: { onPick: (name: string) => void; onClose: () => void }) {
  const margins = useMargenes();
  const book = useAgendaDelTelefono();
  const [query, setQuery] = useState('');
  const settled = useConsultaDiferida(query);
  const indexed = useMemo(() => indexarParaBuscar(book.estado === 'listo' ? book.agenda : []), [book]);
  const found = useMemo(() => buscarEn(indexed, settled), [indexed, settled]);
  const empty = book.estado === 'cargando' ? 'Cargando tus contactos…' : book.estado === 'listo' ? 'Nadie coincide con lo que buscas.' : 'Sin acceso a tus contactos. Escribe el nombre.';
  return (
    <DebtListPage testID="pantalla-persona-deuda" onBack={props.onClose}>
      <FlatList
        data={found}
        keyExtractor={(one) => one.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: LIST_SIDE, paddingTop: 4, paddingBottom: margins.pie + 24 }}
        ListHeaderComponent={
          <View className="mx-3 mb-3 gap-3">
            <PageHeading title="Contactos" />
            <FormCard><FormText Icon={Search} testID="deuda-buscar-persona" value={query} onChangeText={setQuery} placeholder="Buscar contactos…" autoCorrect={false} /></FormCard>
          </View>
        }
        ListEmptyComponent={<Text className="px-8 pt-8 text-center text-[15px] text-on-surface-variant">{empty}</Text>}
        renderItem={({ item, index }) => (
          <CardSlice first={index === 0} last={index === found.length - 1}>
            <FormRow testID={`deuda-persona-${item.id}`} leading={<Avatar nombre={item.nombre} tamano={AVATAR} />} title={item.nombre} titleLines={1} detail={item.telefono} detailLines={1} onPress={() => props.onPick(item.nombre)} />
          </CardSlice>
        )}
      />
    </DebtListPage>
  );
}
