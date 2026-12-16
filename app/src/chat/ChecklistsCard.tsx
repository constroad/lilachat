import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight, SquareCheckBig } from 'lucide-react-native';
import { checklistSummaryLine, checklistsBadge, type ChecklistSummary } from '@lilachat/shared';
import { agendaGet } from '../agenda/agendaApi';
import { CardRows } from '../ui/CardRows';
import { IconTile } from '../ui/IconTile';
import { SectionLabel } from '../ui/SectionLabel';
import { useColores } from '../ui/tema';

/** How many the card shows before «Ver los N checklists». */
const VISIBLE = 3;

/**
 * The chat info's checklists (backlog 30, José 21/10: a checklist could get
 * lost among the messages; design `k-05-checklists-del-chat`): each with its
 * progress and what is late; a tap jumps to its card in the chat.
 */
export function ChecklistsCard(props: { chatId: string; jwt: string; onOpen: (seq: number) => void }) {
  const colors = useColores();
  const [checklists, setChecklists] = useState<ChecklistSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let current = true;
    void agendaGet<{ checklists: ChecklistSummary[] }>(`/checklists?chatId=${props.chatId}`, props.jwt).then((response) => {
      if (!current) return;
      if (response.ok) setChecklists(response.data.checklists);
      else setFailed(true);
    });
    return () => {
      current = false;
    };
  }, [props.chatId, props.jwt]);

  if (failed) return <Text className="mx-[22px] mt-4 text-[13px] text-on-surface-variant">No se pudieron cargar los checklists.</Text>;
  if (!checklists?.length) return null;
  const shown = all ? checklists : checklists.slice(0, VISIBLE);
  return (
    <View testID="tarjeta-checklists">
      <SectionLabel testID="checklists-activos" title="Checklists del chat" aside={checklistsBadge(checklists)} />
      <View className="mx-3">
        <CardRows>
          {shown.map((checklist) => <ChecklistRow key={checklist._id} checklist={checklist} onOpen={props.onOpen} />)}
          {checklists.length > VISIBLE ? (
            <Pressable testID="btn-ver-todos-checklists" onPress={() => setAll((before) => !before)} android_ripple={{ color: colors.outline }} className="min-h-[50px] items-center justify-center">
              <Text className="text-[15px] font-bold text-primary">{all ? 'Ver menos' : `Ver los ${checklists.length} checklists`}</Text>
            </Pressable>
          ) : null}
        </CardRows>
      </View>
    </View>
  );
}

function ChecklistRow({ checklist, onOpen }: { checklist: ChecklistSummary; onOpen: (seq: number) => void }) {
  const colors = useColores();
  const line = checklistSummaryLine(checklist);
  const { cardSeq } = checklist;
  return (
    <Pressable testID={`checklist-del-chat-${checklist._id}`} disabled={!cardSeq} onPress={() => cardSeq && onOpen(cardSeq)} android_ripple={{ color: colors.outline }} className="min-h-[66px] flex-row items-center gap-3 px-4 py-2.5">
      <IconTile Icon={SquareCheckBig} kind="checklist" />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[16px] font-bold text-on-surface">{checklist.title}</Text>
          {line.complete ? (
            <View className="rounded-full bg-en-linea/10 px-2.5 py-0.5">
              <Text className="text-[12px] font-bold text-en-linea">Completo</Text>
            </View>
          ) : null}
        </View>
        <View className="my-1.5 h-1 overflow-hidden rounded-full bg-primary/10">
          <View className="h-full rounded-full bg-primary" style={{ width: `${checklist.total ? (checklist.done / checklist.total) * 100 : 0}%` }} />
        </View>
        <Text className="text-[14px] text-on-surface-variant">
          {line.progress}
          {line.late ? <Text className="font-semibold text-error">{` · ${line.late}`}</Text> : null}
        </Text>
      </View>
      {cardSeq ? <ChevronRight size={20} color={colors['on-surface-variant']} /> : null}
    </Pressable>
  );
}
