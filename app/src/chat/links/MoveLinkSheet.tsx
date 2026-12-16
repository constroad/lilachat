import { useEffect, useState } from 'react';
import { ScrollView, Text, ToastAndroid, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, Folder, FolderX, Plus, RotateCw } from 'lucide-react-native';
import { linkMetaOf, linkTitleOf, type LinkCategory, type LinkNoteItem } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { useColores } from '../../ui/tema';
import { LinkCover } from './LinkCardParts';
import { NameRow, SheetCard, SheetRow } from './SheetRows';
import { categoryNameProblem } from './linkView';
import type { LinkActionResult } from './useChatLinks';

const COVER = 56;
const CHECK = 20;

type Props = {
  item: LinkNoteItem | null;
  categories: readonly LinkCategory[];
  onClose: () => void;
  onMove: (seq: number, categoryId: string | null) => LinkActionResult;
  /** «Nueva categoría»; absent for a channel member (José 30/11). */
  onCreate?: (name: string) => Promise<LinkCategory | string>;
  onRetry: (seq: number) => LinkActionResult;
};

const say = (text: string) => ToastAndroid.show(text, ToastAndroid.SHORT);

/**
 * «Mover a» (José 16/12, prototype out_o9/v8): the link, the categories with the current one marked, a row to add
 * another and, below, what else can be done with the link. One tap moves it, and that choice is final: Lila
 * never moves it again.
 */
export function MoveLinkSheet({ item, ...actions }: Props) {
  return (
    <Sheet visible={item !== null} onClose={actions.onClose} dragArea="handle" keyboard="avoid" maxHeight="86%" tone="sheet" floating testID="hoja-mover-enlace">
      {item ? <MoveLink key={item.seq} item={item} {...actions} /> : null}
    </Sheet>
  );
}

function MoveLink({ item, categories, onClose, onMove, onCreate, onRetry }: Omit<Props, 'item'> & { item: LinkNoteItem }) {
  const colors = useColores();
  const { seq, link } = item;
  const [naming, setNaming] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setProblem('');
  }, [naming]);
  const current = categories.find((one) => one.id === link.categoryId)?.id ?? null;

  const move = async (category: { id: string | null; name: string }): Promise<string | null> => {
    if (category.id === current) {
      onClose();
      return null;
    }
    setBusy(true);
    const failure = await onMove(seq, category.id);
    setBusy(false);
    if (failure) return failure;
    say(`Movido a ${category.name}`);
    onClose();
    return null;
  };
  const tap = (category: { id: string | null; name: string }) => void move(category).then((failure) => setProblem(failure ?? ''));
  const create = async (name: string) => {
    const created = await onCreate!(name);
    return typeof created === 'string' ? created : move(created);
  };
  const retry = () => {
    void onRetry(seq).then((failure) => {
      if (failure) return setProblem(failure);
      say('Leyendo otra vez');
      onClose();
    });
  };
  const mark = <Check size={CHECK} color={colors.primary} />;
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
      <View className="flex-row items-center gap-3.5 px-2 pb-1">
        <LinkCover link={link} width={COVER} height={COVER} radius={16} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={2} className="text-[15px] font-bold leading-[19.5px] text-on-surface">{linkTitleOf(link)}</Text>
          <Text numberOfLines={1} className="mt-0.5 text-[13px] text-on-surface-variant">{linkMetaOf(link)}</Text>
        </View>
      </View>
      {problem ? <Text testID="problema-mover" className="px-2 text-[13px] text-error">{problem}</Text> : null}
      <SheetCard>
        {categories.map((one) => <SheetRow key={one.id} testID={`mover-a-${one.id}`} label={one.name} Icon={Folder} filled={one.id === current} disabled={busy} trailing={one.id === current ? mark : null} onPress={() => tap(one)} />)}
        <SheetRow testID="mover-a-none" label="Sin categoría" Icon={FolderX} disabled={busy} trailing={current === null ? mark : null} onPress={() => tap({ id: null, name: 'Sin categoría' })} />
        {onCreate && !naming ? <SheetRow testID="nueva-categoria" label="Nueva categoría" Icon={Plus} accent onPress={() => setNaming(true)} /> : null}
        {onCreate && naming ? <NameRow testID="nombre-nueva-categoria" action="Crear" check={(name) => categoryNameProblem(name, categories)} onSave={create} /> : null}
      </SheetCard>
      <SheetCard>
        {link.status === 'unreadable' ? <SheetRow testID="reintentar-enlace" label="Reintentar" Icon={RotateCw} onPress={retry} /> : null}
        <SheetRow testID="copiar-enlace" label="Copiar enlace" Icon={Copy} onPress={() => void Clipboard.setStringAsync(link.url).then(() => { say('Enlace copiado'); onClose(); })} />
      </SheetCard>
    </ScrollView>
  );
}
