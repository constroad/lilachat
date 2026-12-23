import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { MessageCircle, Send, TriangleAlert } from 'lucide-react-native';
import { whatsappOfferQuestion, WHATSAPP_ADMIN_ONLY, WHATSAPP_TEXT_MAX, type WhatsappChoice } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { TAB_BODY } from '../ClientTabParts';
import { answerWhatsappOffer, choiceOf, entryMeta, filesLine, groupOf, offerAnswer, sendLabel, STATUS_WORD, writeToWhatsapp, type ClientWhatsappView, type WhatsappLogEntry, type WhatsappTarget } from './clientWhatsappStore';

/**
 * The client's WhatsApp group on the phone (José 23/12), as on the web: the banner over the composer that asks an
 * admin whether the channel's new photos and videos go to the group too (it stays until someone answers), and the
 * «WhatsApp» tab with what went and, for an admin, a box to write to the group as the company.
 */
const COLUMN = { width: '100%', maxWidth: 720, alignSelf: 'center' } as const;

/** With more than one group, a chip per group; the chosen one in the theme's ink. */
function GroupPicker(props: { choices: readonly WhatsappChoice[]; value: string; onChange: (key: string) => void; testID: string }) {
  if (props.choices.length < 2) return null;
  return (
    <ScrollView testID={props.testID} horizontal showsHorizontalScrollIndicator={false} className="flex-grow-0" contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
      {props.choices.map((one) => {
        const on = one.key === props.value;
        return (
          <Pressable key={one.key} testID={`${props.testID}-${one.key}`} onPress={() => props.onChange(one.key)} accessibilityRole="radio" accessibilityState={{ selected: on }} hitSlop={{ top: 5, bottom: 5 }} className={`h-[34px] justify-center rounded-[17px] border px-3 ${on ? 'border-on-surface bg-on-surface' : 'border-outline/25'}`}>
            <Text numberOfLines={1} className={`text-[13px] font-bold ${on ? 'text-surface' : 'text-on-surface'}`}>{`${one.group.name} · ${one.label}`}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function WhatsappOfferBanner(props: { view: ClientWhatsappView | null; target: WhatsappTarget | null }) {
  const colors = useColores();
  const { view, target } = props;
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offer = view?.offer;
  const choice = view ? choiceOf(view, key) : undefined;
  if (!view || !offer || !target || !choice) return null;
  const answer = async (kind: 'send' | 'skip') => {
    setBusy(true);
    setError(null);
    const failed = await answerWhatsappOffer(target, offerAnswer(offer.seqs, kind, choice));
    setBusy(false);
    if (failed) setError(failed);
  };
  const sending = Boolean(offer.sending) || busy;
  const problem = error ?? offer.failed;
  return (
    <View className="px-3 pb-2">
    <View testID="banner-whatsapp" accessibilityLiveRegion="polite" className="gap-2.5 rounded-[22px] border border-en-linea/30 bg-surface px-4 py-3" style={COLUMN}>
      <View className="flex-row items-start gap-3">
        <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-full bg-en-linea/15">
          <MessageCircle size={19} color={colors['en-linea']} />
        </View>
        <Text className="min-w-0 flex-1 text-[14px] font-bold leading-snug text-on-surface">{whatsappOfferQuestion(offer, choice.group.name)}</Text>
      </View>
      {problem ? (
        <View testID="banner-whatsapp-error" className="flex-row items-center gap-1.5">
          <TriangleAlert size={14} color={colors.error} />
          <Text className="min-w-0 flex-1 text-[13px] text-error">{problem}</Text>
        </View>
      ) : null}
      <GroupPicker choices={view.choices} value={choice.key} onChange={setKey} testID="banner-whatsapp-grupo" />
      <View className="flex-row items-center justify-end gap-2">
        <Pressable testID="banner-whatsapp-no" disabled={sending} onPress={() => void answer('skip')} accessibilityRole="button" className={`h-10 justify-center rounded-full px-4 ${sending ? 'opacity-50' : ''}`}>
          <Text className="text-[13px] font-bold text-on-surface-variant">No</Text>
        </Pressable>
        <Pressable testID="banner-whatsapp-si" disabled={sending} onPress={() => void answer('send')} accessibilityRole="button" className={`h-10 flex-row items-center gap-1.5 rounded-full bg-primary px-4 ${sending ? 'opacity-60' : ''}`}>
          {sending ? <ActivityIndicator size="small" color={colors['on-primary']} /> : <Send size={15} color={colors['on-primary']} />}
          <Text className="text-[13px] font-bold text-on-primary">{sendLabel(sending, problem)}</Text>
        </Pressable>
      </View>
    </View>
    </View>
  );
}

function LogEntry(props: { entry: WhatsappLogEntry }) {
  const { entry } = props;
  return (
    <View testID={`whatsapp-entrada-${entry.id}`} className="max-w-[85%] gap-1 self-end rounded-[20px] rounded-br-md bg-primary/10 px-3.5 py-2.5">
      {entry.kind === 'text' ? <Text selectable className="text-[15px] text-on-surface">{entry.text}</Text> : <Text className="text-[15px] font-bold text-on-surface">{filesLine(entry)}</Text>}
      <Text className="text-[12px] text-on-surface-variant">
        {entryMeta(entry)}
        <Text className={entry.status === 'failed' ? 'text-error' : ''}>{STATUS_WORD[entry.status]}</Text>
      </Text>
      {entry.message ? <Text className="text-[12px] text-error">{entry.message}</Text> : null}
    </View>
  );
}

function WriteBox(props: { view: ClientWhatsappView; target: WhatsappTarget; onSent: () => void }) {
  const colors = useColores();
  const [key, setKey] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choice = choiceOf(props.view, key);
  if (!choice) return null;
  const empty = !text.trim();
  const send = async () => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);
    const failed = await writeToWhatsapp(props.target, { text: clean, ...groupOf(choice) });
    setBusy(false);
    if (failed) return setError(failed);
    setText('');
    props.onSent();
  };
  return (
    <View className="border-t border-outline/15 bg-surface px-3 py-2.5">
      <View className="gap-2" style={COLUMN}>
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="text-[12px] text-on-surface-variant">Escribes como la empresa en</Text>
          {props.view.choices.length > 1 ? null : <Text className="text-[12px] font-bold text-on-surface">{choice.group.name}</Text>}
        </View>
        <GroupPicker choices={props.view.choices} value={choice.key} onChange={setKey} testID="whatsapp-grupo" />
        {error ? <Text testID="whatsapp-error" className="text-[13px] text-error">{error}</Text> : null}
        <View className="flex-row items-end gap-2">
          <TextInput
            testID="whatsapp-texto"
            accessibilityLabel="Mensaje para el grupo"
            value={text}
            onChangeText={setText}
            maxLength={WHATSAPP_TEXT_MAX}
            multiline
            placeholder="Mensaje para el grupo"
            placeholderTextColor={colors['on-surface-variant']}
            className="max-h-40 min-h-[44px] flex-1 rounded-[22px] bg-on-surface/5 px-4 py-2.5 text-[15px] text-on-surface"
          />
          <Pressable testID="whatsapp-enviar" accessibilityRole="button" accessibilityLabel="Enviar al grupo" disabled={empty || busy} onPress={() => void send()} className={`h-11 w-11 items-center justify-center rounded-full bg-primary ${empty || busy ? 'opacity-50' : ''}`}>
            {busy ? <ActivityIndicator size="small" color={colors['on-primary']} /> : <Send size={18} color={colors['on-primary']} />}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** The «WhatsApp» tab: what went to the group, newest at the bottom, and the box that rises with the keyboard. */
export function ClientWhatsappPanel(props: { view: ClientWhatsappView | null; target: WhatsappTarget | null; onChanged: () => void }) {
  const { view, target } = props;
  const list = useRef<ScrollView>(null);
  return (
    <KeyboardAvoidingView testID="pestana-whatsapp" behavior="padding" style={{ flex: 1 }}>
      <ScrollView ref={list} className="flex-1" contentContainerStyle={TAB_BODY} keyboardShouldPersistTaps="handled" onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
        <View className="gap-2" style={COLUMN}>
          {view === null ? <Text className="pt-10 text-center text-[14px] text-on-surface-variant">Cargando…</Text> : null}
          {view && !view.log.length ? (
            <Text testID="whatsapp-vacio" className="pt-10 text-center text-[14px] text-on-surface-variant">
              Aquí queda lo que se envía al grupo de WhatsApp del cliente. Pronto también se verá lo que escriben en el grupo.
            </Text>
          ) : null}
          {view?.log.map((entry) => <LogEntry key={entry.id} entry={entry} />)}
        </View>
      </ScrollView>
      {view && target && view.can_write ? <WriteBox view={view} target={target} onSent={props.onChanged} /> : null}
      {view && !view.can_write ? <Text testID="whatsapp-solo-admins" className="border-t border-outline/15 bg-surface px-4 py-3 text-center text-[13px] text-on-surface-variant">{WHATSAPP_ADMIN_ONLY}</Text> : null}
    </KeyboardAvoidingView>
  );
}
