import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CircleCheck, Hash, Lock, Plus } from 'lucide-react-native';
import { normalizeChannelName, type ChannelVisibility, type ClientChannel, type ClientWorkspace } from '@lilachat/shared';
import { SECTION_LABEL_CLASS } from '../ui/oneUi';
import { Sheet } from '../ui/Sheet';
import { useColores } from '../ui/tema';
import { createChannel } from './spacesApi';

const DESCRIPTION_MAX = 200;
const LABEL = `${SECTION_LABEL_CLASS} mb-2 mt-4 px-2`;

/**
 * «Crear canal» (E2; design `e2-16-crear-canal`): its name as it will read
 * («Obra Surco» becomes #obra-surco), what it is for, and whether anyone in
 * the space can join or only by invitation. The design's «canal de obra» and
 * people picker wait for the server to keep them.
 */
export function CreateChannelSheet(props: { visible: boolean; jwt: string; space: ClientWorkspace; onCreated: (channel: ClientChannel) => void; onClose: () => void }) {
  const colors = useColores();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<ChannelVisibility>('public');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const slug = normalizeChannelName(name);

  useEffect(() => {
    if (!props.visible) return;
    setName('');
    setDescription('');
    setVisibility('public');
    setError('');
  }, [props.visible]);

  const create = async () => {
    if (!slug || busy) return;
    setBusy(true);
    const response = await createChannel(props.jwt, props.space.id, { name: slug, descripcion: description.trim() || undefined, visibility });
    setBusy(false);
    if (!response.ok) return setError(response.message ?? 'No se pudo crear el canal.');
    props.onCreated(response.data.channel);
  };
  const choice = (key: ChannelVisibility, title: string, hint: string, Icon: typeof Hash) => (
    <Pressable key={key} testID={`privacidad-${key}`} onPress={() => setVisibility(key)} accessibilityState={{ selected: visibility === key }} className={`min-h-[96px] flex-1 rounded-[26px] border-2 bg-surface p-3.5 ${visibility === key ? 'border-on-surface' : 'border-surface'}`}>
      <View className="flex-row items-center gap-1.5">
        <Icon size={16} color={visibility === key ? colors['on-surface'] : colors['on-surface-variant']} />
        <Text className="flex-1 text-[15px] font-bold text-on-surface">{title}</Text>
        {visibility === key ? <CircleCheck size={18} color={colors['on-surface']} /> : null}
      </View>
      <Text className="mt-1.5 text-[13px] text-on-surface-variant">{hint}</Text>
    </Pressable>
  );

  return (
    <Sheet visible={props.visible} onClose={props.onClose} onBack={() => !name && props.onClose()} testID="hoja-crear-canal" tone="background" className="max-h-[90%] px-3" dragArea="handle" bottomRoom={8} keyboard="avoid">
      <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
        <View className="flex-row items-center px-2">
          <Text className="flex-1 text-[18px] font-extrabold text-on-surface">Crear canal</Text>
          <Pressable testID="crear-canal-descartar" onPress={props.onClose} className="min-h-[44px] justify-center px-2">
            <Text className="text-[15px] font-semibold text-primary">Descartar</Text>
          </Pressable>
        </View>
        <Text className="px-2 text-[13px] text-on-surface-variant">{`Los canales ordenan los temas de obra, cuadrillas y despachos de ${props.space.name}.`}</Text>
        <Text className={LABEL}>Nombre del canal</Text>
        <View className="min-h-[52px] flex-row items-center rounded-[26px] bg-surface px-4">
          <Text className="mr-1 text-[18px] text-on-surface-variant">#</Text>
          <TextInput testID="input-nombre-canal" value={name} onChangeText={(value) => { setName(value); setError(''); }} autoCapitalize="none" autoCorrect={false} placeholder="obra-surco" placeholderTextColor={colors['on-surface-variant']} className="flex-1 text-[17px] text-on-surface" />
          {slug ? <CircleCheck size={20} color={colors['en-linea']} /> : null}
        </View>
        <Text className="mt-1.5 px-2 text-[12px] text-on-surface-variant">{slug && slug !== name.trim() ? `Quedará como #${slug}` : 'Minúsculas, números o guiones, sin espacios.'}</Text>
        <Text className={LABEL}>Descripción</Text>
        <TextInput testID="input-descripcion-canal" value={description} onChangeText={setDescription} maxLength={DESCRIPTION_MAX} multiline placeholder="Coordinación diaria de la obra Surco" placeholderTextColor={colors['on-surface-variant']} className="min-h-[72px] rounded-[26px] bg-surface px-4 py-3 text-[15px] text-on-surface" />
        <Text className={LABEL}>Privacidad del canal</Text>
        <View className="flex-row gap-3">
          {choice('public', 'Público', 'Cualquiera del espacio puede unirse.', Hash)}
          {choice('private', 'Privado', 'Solo por invitación.', Lock)}
        </View>
        {error ? <Text testID="error-crear-canal" className="mt-3 px-2 text-[13px] text-error">{error}</Text> : null}
        <Pressable testID="btn-confirmar-canal" disabled={!slug || busy} onPress={() => void create()} className={`mt-5 min-h-[54px] flex-row items-center justify-center gap-2 rounded-full bg-primary ${!slug || busy ? 'opacity-50' : ''}`}>
          <Plus size={20} color={colors['on-primary']} />
          <Text className="text-[17px] font-bold text-on-primary">{busy ? 'Creando…' : 'Crear canal'}</Text>
        </Pressable>
      </ScrollView>
    </Sheet>
  );
}
