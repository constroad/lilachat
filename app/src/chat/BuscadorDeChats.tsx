import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Pencil, Plus, Search, X } from 'lucide-react-native';
import { listFilter, listIdOf, type ChatList, type CountedFilter, type FiltroDeChats } from '@lilachat/shared';
import { useColores } from '../ui/tema';

/**
 * El buscador y los chips de la lista de chats, como WhatsApp (salió de
 * `ChatListScreen`, que pasaba de 700 líneas).
 */
export function BuscadorDeChats(props: {
  busqueda: string;
  onBuscar: (texto: string) => void;
  filtro: FiltroDeChats;
  onFiltrar: (filtro: FiltroDeChats) => void;
  cuentas: Record<CountedFilter, number>;
  /** Lists of my own (pending 45): a chip each after the fixed ones; a long press edits it. */
  listas?: readonly ChatList[];
  onNuevaLista?: () => void;
  onEditarLista?: (listId: string) => void;
}) {
  const colores = useColores();
  const { busqueda, filtro, cuentas } = props;
  return (
    <>
    <View className="px-4 pb-2 pt-1">
      <View className="flex-row items-center gap-2 rounded-full bg-primary/[0.07] px-4">
        <Search size={18} color={colores.primary} />
        <TextInput
          testID="buscar-chats"
          value={busqueda}
          onChangeText={props.onBuscar}
          placeholder="Buscar"
          placeholderTextColor={colores['on-surface-variant']}
          className="min-h-[44px] min-w-0 flex-1 text-[15px] text-on-surface"
        />
        {busqueda ? (
          <Pressable
            testID="btn-limpiar-busqueda"
            accessibilityLabel="Limpiar la búsqueda"
            onPress={() => props.onBuscar('')}
            className="h-11 w-11 items-center justify-center"
          >
            <X size={16} color={colores['on-surface-variant']} />
          </Pressable>
        ) : null}
      </View>
    </View>

    {/* Los chips scrollean en horizontal: son tres y entran, pero el
        contador puede empujarlos en pantallas angostas y una fila de
        filtros partida en dos se ve rota. */}
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // Un ScrollView dentro de una columna CRECE hasta llenar lo que
      // sobra: sin esto la fila de chips se comía media pantalla y dejaba
      // dos huecos enormes alrededor.
      style={{ flexGrow: 0 }}
      // `alignItems: 'center'` NO es cosmético: sin él el ScrollView
      // estira a los hijos a TODA su altura y los chips salen como
      // píldoras gigantes. Visto en el emulador.
      contentContainerStyle={{
        paddingHorizontal: 16,
        gap: 8,
        paddingBottom: 8,
        alignItems: 'center',
      }}
    >
      {(
        [
          { id: 'todos', etiqueta: 'Todos', cuenta: 0 },
          { id: 'no-leidos', etiqueta: 'No leídos', cuenta: cuentas['no-leidos'] },
          { id: 'grupos', etiqueta: 'Grupos', cuenta: cuentas.grupos },
          { id: 'deudas', etiqueta: 'Deudas', cuenta: cuentas.deudas },
          // Los chats contigo mismo (José, 19/10).
          { id: 'borradores', etiqueta: 'Borradores', cuenta: cuentas.borradores },
          ...(props.listas ?? []).map((lista) => ({ id: listFilter(lista.id), etiqueta: lista.name, cuenta: 0, listId: lista.id })),
        ] satisfies { id: FiltroDeChats; etiqueta: string; cuenta: number; listId?: string }[]
      ).map((chip) => {
        const activo = filtro === chip.id;
        const listId = 'listId' in chip ? chip.listId : undefined;
        return (
          <Pressable
            key={chip.id}
            testID={`filtro-${chip.id}`}
            accessibilityRole="button"
            accessibilityState={{ selected: activo }}
            onPress={() => props.onFiltrar(chip.id)}
            onLongPress={listId && props.onEditarLista ? () => props.onEditarLista?.(listId) : undefined}
            hitSlop={{ top: 4, bottom: 4 }}
            className={`min-h-[36px] flex-row items-center gap-1.5 rounded-full border px-4 ${
              // Como FL6: el apagado es gris neutro y lleno, no otro lavanda
              // con borde. El borde transparente evita el salto al activarlo.
              activo ? 'border-primary/50 bg-primary/[0.08]' : 'border-transparent bg-surface-variant'
            }`}
          >
            <Text
              className={`text-[13px] font-medium ${activo ? 'text-primary' : 'text-on-surface'}`}
            >
              {chip.etiqueta}
            </Text>
            {chip.cuenta > 0 ? (
              <Text
                className={`shrink-0 text-[13px] font-medium ${activo ? 'text-primary' : 'text-on-surface'}`}
              >
                {chip.cuenta}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
      {/* With a list open, a visible way to edit or delete it (José, 23/10: «no hay cómo borrar el que yo creé o editarlo»); the long press stays. */}
      {listIdOf(filtro) && props.onEditarLista ? (
        <Pressable
          testID="btn-editar-lista"
          accessibilityRole="button"
          accessibilityLabel="Editar o eliminar esta lista"
          onPress={() => props.onEditarLista?.(listIdOf(filtro)!)}
          hitSlop={{ top: 4, bottom: 4 }}
          className="min-h-[36px] w-11 items-center justify-center rounded-full border border-transparent bg-surface-variant"
        >
          <Pencil size={15} color={colores['on-surface']} />
        </Pressable>
      ) : null}
      {props.onNuevaLista ? (
        <Pressable
          testID="filtro-nueva-lista"
          accessibilityRole="button"
          accessibilityLabel="Nueva lista"
          onPress={props.onNuevaLista}
          hitSlop={{ top: 4, bottom: 4 }}
          className="min-h-[36px] flex-row items-center gap-1 rounded-full border border-transparent bg-surface-variant px-4"
        >
          <Plus size={14} color={colores['on-surface']} />
          <Text className="text-[13px] font-medium text-on-surface">Lista</Text>
        </Pressable>
      ) : null}
    </ScrollView>
    </>
  );
}
