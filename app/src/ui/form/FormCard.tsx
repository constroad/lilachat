import { Children, Fragment, isValidElement, type ReactNode, type Ref } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Interruptor } from '../Interruptor';
import { CARD_CLASS } from '../oneUi';
import { useColores } from '../tema';
import { useTellFocus } from './useFocusedField';

/** From the edge to a row's text: 16, its 36 circle and 12 of air (prototype `.srow`). */
const LINE_AT_TEXT = 64;
const LINE_INSET = 20;

/**
 * The rows of a form in one card (prototype `.card`, `out_o9/v9`), a fine line between them: from where
 * the text starts, or inset at both sides beside a `flush` row (a text field, a row without an icon).
 * A child that draws nothing would leave a line: what is conditional is decided by the caller.
 */
export function FormCard({ children, testID }: { children: ReactNode; testID?: string }) {
  const rows = Children.toArray(children);
  return (
    <View testID={testID} className={CARD_CLASS}>
      {rows.map((row, index) => {
        const flush = isFlush(row) || isFlush(rows[index - 1]);
        return (
          // By the row's own key: taking one out must not remount the ones after it.
          <Fragment key={isValidElement(row) ? row.key : index}>
            {index > 0 ? <View className="h-px bg-outline/15" style={{ marginLeft: flush ? LINE_INSET : LINE_AT_TEXT, marginRight: flush ? LINE_INSET : 0 }} /> : null}
            {row}
          </Fragment>
        );
      })}
    </View>
  );
}

/** Its text starts at the edge: a text field or a row with nothing at its left. */
function isFlush(row: ReactNode): boolean {
  if (!isValidElement<{ flush?: boolean; Icon?: LucideIcon; leading?: ReactNode }>(row)) return false;
  const bare = (row.type === FormText || row.type === FormRow || row.type === FormSwitch) && !row.props.Icon && !row.props.leading;
  return row.props.flush === true || bare;
}

/** The tinted circle of a row's icon. */
export function RowCircle({ Icon, children }: { Icon?: LucideIcon; children?: ReactNode }) {
  const colors = useColores();
  return <View className="h-9 w-9 items-center justify-center rounded-full bg-primary/10">{Icon ? <Icon size={20} color={colors.primary} /> : children}</View>;
}

export type FormRowProps = {
  testID?: string;
  Icon?: LucideIcon;
  /** Instead of the icon: an avatar, a number, a check. */
  leading?: ReactNode;
  title: string;
  titleLines?: number;
  /** A row that adds one more («Agregar opción»). */
  titleTone?: 'accent';
  /** The line under it; a part of it may carry its own tone. */
  detail?: ReactNode;
  detailTone?: 'muted' | 'error';
  detailLines?: number;
  /** At the right: what it is set to. `accent`: it can be changed here. */
  value?: string;
  valueTone?: 'accent' | 'muted';
  valueTestID?: string;
  right?: ReactNode;
  /** The arrow of a row that leads somewhere. */
  chevron?: boolean;
  /** No icon: the text starts 20 from the edge and so does its line. */
  flush?: boolean;
  /** Its field has the keyboard (prototype `.act`). */
  active?: boolean;
  accessibilityLabel?: string;
  /** It opens and closes what is under it. */
  expanded?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Under the row, in the same card: the days of «Semanal», a field that opens. */
  children?: ReactNode;
};

/** What the row is and the line under it. */
function RowText(props: Pick<FormRowProps, 'title' | 'titleLines' | 'titleTone' | 'detail' | 'detailTone' | 'detailLines'>) {
  return (
    <View className="min-w-0 flex-1">
      <Text className={`text-[16px] ${props.titleTone === 'accent' ? 'font-bold text-primary' : 'font-semibold text-on-surface'}`} numberOfLines={props.titleLines ?? 2}>{props.title}</Text>
      {props.detail ? <Text numberOfLines={props.detailLines} className={`text-[13px] leading-[18px] ${props.detailTone === 'error' ? 'font-bold text-error' : 'text-on-surface-variant'}`}>{props.detail}</Text> : null}
    </View>
  );
}

export function FormRow(props: FormRowProps) {
  const colors = useColores();
  const line = (
    <View className={`min-h-[64px] flex-row items-center gap-3 py-2 ${props.flush || !(props.Icon || props.leading) ? 'px-5' : 'px-4'} ${props.disabled ? 'opacity-50' : ''} ${props.active ? 'rounded-[20px] border-2 border-primary' : ''}`}>
      {props.leading ?? (props.Icon ? <RowCircle Icon={props.Icon} /> : null)}
      <RowText {...props} />
      {props.value ? <Text testID={props.valueTestID} numberOfLines={1} className={`max-w-[58%] shrink-0 text-right text-[15px] ${props.valueTone === 'muted' ? 'text-on-surface-variant' : 'font-bold text-primary'}`}>{props.value}</Text> : null}
      {props.right}
      {props.chevron ? <ChevronRight size={20} color={colors['on-surface-variant']} /> : null}
    </View>
  );
  return (
    <View>
      {props.onPress || props.onLongPress ? (
        <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={props.accessibilityLabel} accessibilityState={{ disabled: Boolean(props.disabled), expanded: props.expanded }} disabled={props.disabled} onPress={props.onPress} onLongPress={props.onLongPress} android_ripple={{ color: colors.outline }}>
          {line}
        </Pressable>
      ) : (
        <View testID={props.testID}>{line}</View>
      )}
      {props.children}
    </View>
  );
}

/** A row that is on or off, all of it the control. The `testID` is the switch's; the row's, `<testID>-fila`. */
export function FormSwitch(props: { testID: string; Icon?: LucideIcon; title: string; detail?: string; value: boolean; disabled?: boolean; flush?: boolean; onChange: (value: boolean) => void }) {
  return (
    <FormRow
      testID={`${props.testID}-fila`}
      Icon={props.Icon}
      title={props.title}
      detail={props.detail}
      flush={props.flush}
      disabled={props.disabled}
      onPress={() => props.onChange(!props.value)}
      right={<Interruptor testID={props.testID} value={props.value} disabled={props.disabled} onValueChange={props.onChange} />}
    />
  );
}

type FormTextProps = TextInputProps & {
  /** The first field of the form, what the thing is called (prototype `.txt.big`). */
  big?: boolean;
  /** At the right: paste, clear. */
  right?: ReactNode;
  /** With its icon, it lines up with the rows around it. */
  Icon?: LucideIcon;
  /** Instead of the icon: the number of an option. */
  leading?: ReactNode;
  inputRef?: Ref<TextInput>;
};

/** A text field that is a row of the card: no box and no label over it, what it asks is its placeholder. */
export function FormText({ big, right, Icon, leading, inputRef, onFocus, ...input }: FormTextProps) {
  const colors = useColores();
  const tellFocus = useTellFocus();
  return (
    <View className={`flex-row items-center gap-3 ${Icon || leading ? 'px-4' : 'px-5'}`}>
      {leading ?? (Icon ? <RowCircle Icon={Icon} /> : null)}
      <TextInput
        accessibilityLabel={input.placeholder}
        placeholderTextColor={colors['on-surface-variant']}
        {...input}
        ref={inputRef}
        onFocus={(event) => {
          tellFocus();
          onFocus?.(event);
        }}
        className={`min-w-0 flex-1 px-0 text-on-surface ${big ? 'min-h-[68px] py-3 text-[21px] font-extrabold tracking-tight' : 'min-h-[60px] py-3 text-[17px] font-semibold'}`}
      />
      {right}
    </View>
  );
}

/** Over a card: what it holds, and how many (prototype `.sl`). */
export function FormLabel({ title, count, testID }: { title: string; count?: number; testID?: string }) {
  return (
    <Text testID={testID} accessibilityRole="header" className="px-2 pt-2.5 text-[15px] font-extrabold text-on-surface">
      {title}
      {count !== undefined ? <Text className="font-semibold text-on-surface-variant">{`  ${count}`}</Text> : null}
    </Text>
  );
}

/** What went wrong, where it went wrong. */
export function FormError({ text, testID, centered }: { text?: string | null; testID?: string; centered?: boolean }) {
  return text ? <Text testID={testID} accessibilityLiveRegion="polite" className={`px-2 text-[14px] font-bold leading-5 text-error ${centered ? 'text-center' : ''}`}>{text}</Text> : null;
}

/** A quiet line under a card, with a small icon (prototype `.hint`). */
export function FormHint({ text, Icon, testID, align = 'center' }: { text: string; Icon?: LucideIcon; testID?: string; align?: 'center' | 'left' }) {
  const colors = useColores();
  return (
    <View className={`flex-row items-center gap-2 px-3 py-1.5 ${align === 'center' ? 'justify-center' : ''}`}>
      {Icon ? <Icon size={16} color={colors['on-surface-variant']} /> : null}
      <Text testID={testID} className={`shrink text-[13px] leading-[18px] text-on-surface-variant ${align === 'center' ? 'text-center' : ''}`}>{text}</Text>
    </View>
  );
}
