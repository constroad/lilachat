import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Phone } from 'lucide-react-native';
import { prospectNameOf, prospectTimeOf, rowLinesOf, rowScoreOf, rowStatusOf, type ProspectView } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { inicialesDe } from '../../ui/avatarMotor';
import { useColores } from '../../ui/tema';
import { Pill } from './daliParts';

/** The row's circle (dp): the chats list's size (prototype `.av`, 48). */
const ROW_AVATAR = 48;
/** The phone inside the circle of a prospect without a name, against the circle's side. */
const PHONE_ICON_SCALE = 0.45;
/** Where the line between two rows starts: past the circle, as One UI's card (prototype: 72 px). */
const DIVIDER_INSET = 76;

/** A prospect's circle: the app's avatar in the person's tone, with a phone while it has no name yet (dl-01 v3). */
export function ProspectAvatar({ name, size }: { name: string; size: number }) {
  const colors = useColores();
  const phone = inicialesDe(name) ? undefined : <Phone size={Math.round(size * PHONE_ICON_SCALE)} color={colors.primary} />;
  return <Avatar nombre={name} tamano={size} icono={phone} />;
}

type RowProps = { prospect: ProspectView; unread?: number; selected: boolean; now: Date; divider?: boolean; onOpen: (prospect: ProspectView) => void };

/**
 * A prospect in the inbox, One UI (prototype out_o9/v5, `daliInbox()`): the circle; the name and when; what was asked;
 * the ONE pill of what to do (late, what is missing or the stage, dl-01 v4, as the web) with «service · origin · who
 * attends»; and on the right the score and the unread count. The row has no box of its own: it sits in its section's
 * card, with a line over it when it is not the first. Selected = its conversation is open beside it (tablet).
 */
export const ProspectRow = memo(function ProspectRow(props: RowProps) {
  const colors = useColores();
  const { prospect, now, selected } = props;
  const name = prospectNameOf(prospect);
  const unread = props.unread ?? 0;
  const status = rowStatusOf(prospect, now);
  const lines = rowLinesOf(prospect, now);
  const score = rowScoreOf(prospect.score);
  return (
    <Pressable
      testID={`fila-prospecto-${prospect.id}`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => props.onOpen(prospect)}
      android_ripple={{ color: colors.outline }}
      className={`flex-row items-start gap-3 px-4 py-3 ${selected ? 'bg-primary/10' : ''}`}
    >
      {props.divider ? <View style={{ left: DIVIDER_INSET }} className="absolute right-0 top-0 h-px bg-outline/15" /> : null}
      <ProspectAvatar name={name} size={ROW_AVATAR} />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-baseline gap-2">
          <Text numberOfLines={1} className={`min-w-0 flex-1 text-[16px] text-on-surface ${unread > 0 ? 'font-extrabold' : 'font-bold'}`}>{name}</Text>
          <Text className={`shrink-0 text-[12px] ${unread > 0 || selected ? 'font-bold text-primary' : 'text-on-surface-variant'}`}>{prospectTimeOf(prospect.lastActivityAt, now)}</Text>
        </View>
        <Text testID="pedido-prospecto" numberOfLines={1} className="mt-0.5 text-[14px] text-on-surface-variant">{lines.ask ?? ' '}</Text>
        <View className="mt-1.5 flex-row items-center gap-1.5">
          <View testID="estado-prospecto" style={{ flexShrink: 1 }} className="flex-row">
            <Pill shrink tone={status.tone}>{status.text}</Pill>
          </View>
          <Text testID="meta-prospecto" numberOfLines={1} style={{ flexShrink: 100 }} className="min-w-0 text-[12px] text-on-surface-variant">{lines.meta}</Text>
        </View>
      </View>
      <View className="shrink-0 items-end gap-1.5 pt-0.5">
        {score ? <Text testID="puntaje-prospecto" accessibilityLabel={`${score.score} puntos`} className="text-[13px] font-extrabold text-on-surface">{String(score.score)}</Text> : null}
        {unread > 0 ? (
          <View testID="sin-leer-prospecto" className="h-[22px] min-w-[22px] items-center justify-center rounded-full bg-primary px-1.5">
            <Text className="text-[12px] font-extrabold text-on-primary">{String(unread)}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});
