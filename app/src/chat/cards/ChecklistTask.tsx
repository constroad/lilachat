import { useState } from 'react';
import { Pressable, Text, TextInput, ToastAndroid, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { CHECKLIST_LIMITS, formatClock, type ChecklistItem } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { TaskMeta } from '../TaskMeta';
import { RoundCheck } from './RoundCheck';

type TaskProps = { item: ChecklistItem; index: number; me: string; nameOf: (userId: string) => string; canTick: boolean; canEdit: boolean; onTick: () => void; /** Without it the text only reads. */ onOpen?: () => void };

/**
 * A task of the card. Two targets, never one with two gestures (José, 21/10: editing and ticking
 * were one and it felt unstable): only the circle ticks; the text opens the task. No long press here: the card's own selects.
 */
export function ChecklistTask({ item, index, me, nameOf, canTick, canEdit, onTick, onOpen }: TaskProps) {
  const done = Boolean(item.doneBy);
  // An assigned task is ticked by its person or the author (José, 21/10); the others hear why.
  const explain = () => ToastAndroid.show(`Es de ${item.assignee ? nameOf(item.assignee) : ''}: solo esa persona o quien creó el checklist la marca.`, ToastAndroid.SHORT);
  return (
    <View testID={`checklist-tarea-${index}`} className="min-h-[44px] flex-row items-center">
      <Pressable testID={`checklist-marcar-${index}`} disabled={!canTick && !item.assignee} onPress={canTick ? onTick : explain} accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled: !canTick }} accessibilityLabel={item.text} className="-ml-3 h-11 w-12 items-center justify-center self-start">
        <RoundCheck on={done} dim={!canTick} />
      </Pressable>
      <Pressable testID={`checklist-editar-${index}`} disabled={!onOpen} onPress={onOpen} accessibilityHint={canEdit ? 'Edita la tarea, el responsable y la fecha' : undefined} className="min-h-[44px] min-w-0 flex-1 justify-center py-1.5">
        <Text className={`text-[15px] font-semibold leading-5 ${done ? 'text-on-surface-variant line-through' : 'text-on-surface'}`}>{item.text}</Text>
        {item.doneBy && item.doneAt ? (
          <Text className="mt-0.5 text-[12px] text-on-surface-variant">{`Hecha por ${item.doneBy === me ? 'ti' : nameOf(item.doneBy)} · ${formatClock(item.doneAt)}`}</Text>
        ) : (
          <TaskMeta item={item} index={index} name={item.assignee ? (item.assignee === me ? 'Tú' : nameOf(item.assignee)) : null} showEmpty={canEdit} />
        )}
      </Pressable>
    </View>
  );
}

/** «Agregar tarea», and the field it turns into. */
export function AddTask({ onAdd }: { onAdd: (text: string) => Promise<boolean> }) {
  const colors = useColores();
  const [text, setText] = useState<string | null>(null);
  if (text === null) {
    return (
      <Pressable testID="checklist-agregar" accessibilityRole="button" onPress={() => setText('')} className="min-h-[44px] flex-row items-center gap-3">
        <Plus size={22} color={colors.primary} />
        <Text className="text-[15px] font-bold text-primary">Agregar tarea</Text>
      </Pressable>
    );
  }
  const submit = () => void onAdd(text).then((added) => added && setText(null));
  return (
    <View className="flex-row items-center gap-2 py-1.5">
      <TextInput testID="checklist-nueva-tarea" autoFocus value={text} onChangeText={setText} onSubmitEditing={submit} maxLength={CHECKLIST_LIMITS.item} returnKeyType="done" placeholder="Nueva tarea" placeholderTextColor={colors['on-surface-variant']} className="min-h-[44px] min-w-0 flex-1 rounded-full bg-background px-4 text-[15px] text-on-surface" />
      <Pressable testID="checklist-guardar-tarea" accessibilityRole="button" onPress={submit} className="h-11 items-center justify-center rounded-full bg-on-surface px-4">
        <Text className="text-[14px] font-extrabold text-surface">Agregar</Text>
      </Pressable>
    </View>
  );
}
