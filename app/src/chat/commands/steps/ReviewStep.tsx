import { Pressable, Text, View } from 'react-native';
import { reviewFieldsOf, reviewRows, type FormField, type ReviewRow, type StepFormPreset, type StepSession, type StepSessionState } from '@lilachat/shared';
import { BigInput, Question, StepError } from './stepPieces';
import { useStepDate } from './StepDate';

/** «Revisa y guarda»: every answer with its «Cambiar», the date, and the note if there is one to write. */
export function ReviewStep({ preset, session, state }: { preset: StepFormPreset; session: StepSession; state: StepSessionState }) {
  const rows = reviewRows(preset, session.steps, session.fields, state.values, { now: new Date(), files: session.files(), known: session.form.known });
  const notes = reviewFieldsOf(session.steps, session.fields).filter((field): field is Extract<FormField, { kind: 'text' }> => field.kind === 'text');
  return (
    <>
      <Question>Revisa y guarda</Question>
      <View testID="revision" className="overflow-hidden rounded-[26px] bg-surface">
        {rows.map((row, index) => {
          const date = session.fields.find((field): field is Extract<FormField, { kind: 'date' }> => field.name === row.field && field.kind === 'date');
          const key = `${row.key}-${row.label}`;
          const line = { row, first: index === 0, error: state.errors[row.field ?? ''] };
          if (row.fixed) return <FixedRow key={key} {...line} />;
          return date ? <DateRow key={key} {...line} field={date} value={state.values[date.name]} onChange={(value) => session.type({ [date.name]: value })} /> : <Row key={key} {...line} onPress={() => session.open(row.key)} />;
        })}
      </View>
      {notes.map((field) => (
        <View key={field.name} className="gap-2">
          <View className="flex-row items-baseline justify-between gap-2 px-2 pt-1">
            <Text className="flex-shrink text-[16px] font-bold text-on-surface">{preset.review?.[field.name]?.label ?? field.label}</Text>
            {field.required ? null : <Text className="text-[15px] text-on-surface-variant">opcional</Text>}
          </View>
          <BigInput testID={`campo-${field.name}`} value={state.values[field.name]} placeholder="Escríbelo aquí" maxLength={field.maxLength} multiline onChange={(text) => session.type({ [field.name]: text === '' ? undefined : text })} />
          <StepError text={state.errors[field.name]} />
        </View>
      ))}
    </>
  );
}

function Row(props: { row: ReviewRow; first: boolean; error?: string; onPress: () => void }) {
  return (
    <Pressable testID={`cambiar-${props.row.field ?? props.row.key}${props.row.label.includes(',') ? '-datos' : ''}`} accessibilityRole="button" accessibilityLabel={`${props.row.label}: ${props.row.text}. Cambiar`} onPress={props.onPress} className={`min-h-[68px] flex-row items-center gap-3 px-[18px] py-2.5 ${props.first ? '' : 'border-t border-outline/15'}`}>
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] text-on-surface-variant">{props.row.label}</Text>
        <Text className="text-[18px] font-bold text-on-surface">{props.row.text}</Text>
        <StepError text={props.error} />
      </View>
      <Text className="text-[16px] font-bold text-primary">Cambiar</Text>
    </Pressable>
  );
}

/** What the place already knew: read before saving, never changed here by accident. */
function FixedRow(props: { row: ReviewRow; first: boolean }) {
  return (
    <View testID={`fijo-${props.row.key}`} accessible className={`min-h-[68px] justify-center px-[18px] py-2.5 ${props.first ? '' : 'border-t border-outline/15'}`}>
      <Text className="text-[15px] text-on-surface-variant">{props.row.label}</Text>
      <Text className="text-[18px] font-bold text-on-surface">{props.row.text}</Text>
      {props.row.sub ? <Text className="text-[15px] text-on-surface-variant">{props.row.sub}</Text> : null}
    </View>
  );
}

function DateRow(props: { row: ReviewRow; first: boolean; error?: string; field: Extract<FormField, { kind: 'date' }>; value: unknown; onChange: (value: string) => void }) {
  const date = useStepDate(props.field, props.value, props.onChange);
  return <><Row row={props.row} first={props.first} error={props.error} onPress={date.open} />{date.picker}</>;
}
