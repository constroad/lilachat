import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ArrowLeft, Check, KeyRound, Trash2 } from 'lucide-react-native';
import { canDeleteSpace, membersLabel, SPACE_RUBROS, type ClientWorkspace } from '@lilachat/shared';
import { Modal } from '../ui/Modal';
import { Interruptor } from '../ui/Interruptor';
import { useColores } from '../ui/tema';
import { useMargenes } from '../ui/useMargenes';
import { SpaceLogo } from './SpaceSwitcherSheet';
import { removeSpaceLogo, updateSpace, uploadSpaceLogo } from './spacesApi';
import { elegirFotoRedonda } from '../chat/fotoDeGrupo';
import { IntegrationsSection } from './IntegrationsSection';
import { DeleteSpaceScreen } from './DeleteSpaceScreen';
import { CameraLogoRow } from './CameraLogoRow';
import { Alert } from '../ui/ask/alert';

const NAME_MAX = 60;

/**
 * «Ajustes del espacio» (design `e1-12-ajustes-espacio`), for admins: the
 * name, the trade, whether an admin approves who comes in, and a new code
 * (the old one stops working), and its logo: an image, or its initials.
 */
export function SpaceSettingsScreen(props: { space: ClientWorkspace; jwt: string; onSaved: (space: ClientWorkspace) => void; onClose: () => void; onOpenApp?: (appId: string) => void; onDeleted?: () => void }) {
  const colors = useColores();
  const margins = useMargenes();
  const { space } = props;
  const [name, setName] = useState(space.name);
  const [rubro, setRubro] = useState(space.rubro ?? '');
  const [approval, setApproval] = useState(space.joinPolicy === 'approval');
  const [taskNotices, setTaskNotices] = useState(space.taskNotices === true);
  const [lilaChat, setLilaChat] = useState(space.lilaChat === true);
  const [code, setCode] = useState(space.joinCode);
  const [logoUrl, setLogoUrl] = useState(space.logoUrl);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const clean = name.trim();
  const changed = clean !== space.name || rubro !== (space.rubro ?? '') || approval !== (space.joinPolicy === 'approval') || taskNotices !== (space.taskNotices === true) || lilaChat !== (space.lilaChat === true);

  const save = async (change: Parameters<typeof updateSpace>[2]) => {
    setBusy(true);
    const response = await updateSpace(props.jwt, space.id, change);
    setBusy(false);
    if (!response.ok) return setError(response.message ?? 'No se pudo guardar.');
    setError('');
    setCode(response.data.workspace.joinCode);
    props.onSaved(response.data.workspace);
  };
  const changeLogo = async () => {
    const picked = await elegirFotoRedonda({ titulo: 'Logo del espacio', mensaje: 'Lo ven todos los del espacio.', nombrePorDefecto: 'logo.jpg' });
    if (picked.tipo !== 'foto') return;
    setBusy(true);
    const sent = await uploadSpaceLogo(props.jwt, space.id, picked.foto);
    setBusy(false);
    if (!sent.ok) return setError(sent.message);
    setError('');
    setLogoUrl(sent.workspace.logoUrl);
    props.onSaved(sent.workspace);
  };
  const removeLogo = async () => {
    setBusy(true);
    const response = await removeSpaceLogo(props.jwt, space.id);
    setBusy(false);
    if (!response.ok) return setError(response.message ?? 'No se pudo quitar el logo.');
    setLogoUrl(undefined);
    props.onSaved(response.data.workspace);
  };
  const newCode = () => Alert.alert('¿Cambiar el código?', 'El código actual deja de funcionar. Quienes ya están en el espacio siguen igual.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Cambiar', onPress: () => void save({ newCode: true }) }]);

  if (deleting) return <DeleteSpaceScreen space={space} jwt={props.jwt} onDeleted={() => props.onDeleted?.()} onClose={() => setDeleting(false)} />;
  return (
    <Modal visible animationType="slide" onRequestClose={props.onClose}>
      <View testID="pantalla-ajustes-espacio" className="flex-1 bg-background" style={{ paddingTop: margins.cabecera }}>
        <View className="flex-row items-center gap-2 border-b border-outline/10 px-3 pb-2">
          <Pressable testID="ajustes-espacio-volver" onPress={props.onClose} accessibilityLabel="Volver" className="h-11 w-11 items-center justify-center">
            <ArrowLeft size={22} color={colors['on-surface']} />
          </Pressable>
          <View className="min-w-0 flex-1">
            <Text numberOfLines={1} className="text-[11px] font-bold uppercase tracking-widest text-primary">{space.name}</Text>
            <Text className="text-[18px] font-bold text-on-surface">Ajustes del espacio</Text>
          </View>
          <Pressable testID="ajustes-espacio-guardar" disabled={!clean || !changed || busy} onPress={() => void save({ name: clean, rubro: rubro || undefined, joinPolicy: approval ? 'approval' : 'open', taskNotices, lilaChat })} className={`min-h-[44px] flex-row items-center gap-1.5 rounded-xl bg-primary px-3 ${!clean || !changed || busy ? 'opacity-40' : ''}`}>
            <Check size={16} color={colors['on-primary']} />
            <Text className="text-[14px] font-bold text-on-primary">Guardar</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: margins.pie + 24 }} keyboardShouldPersistTaps="handled">
          <View className="flex-row items-center gap-2">
            <Text className="rounded-md border border-en-linea/40 bg-en-linea/10 px-2 py-0.5 text-[11px] font-bold text-en-linea">ACTIVO</Text>
            <Text className="flex-1 text-[14px] text-on-surface-variant">{`${membersLabel(space.members)} activos`}</Text>
          </View>
          {error ? <Text testID="error-ajustes-espacio" className="mt-3 text-[13px] text-error">{error}</Text> : null}
          <IdentitySection space={space} jwt={props.jwt} onSaved={props.onSaved} onError={setError} name={name} rubro={rubro} logoUrl={logoUrl} busy={busy} onName={setName} onRubro={setRubro} onChangeLogo={() => void changeLogo()} onRemoveLogo={() => void removeLogo()} />
          <JoinSection code={code} approval={approval} busy={busy} onNewCode={newCode} onApproval={setApproval} />
          <NoticesSection taskNotices={taskNotices} onTaskNotices={setTaskNotices} lilaChat={lilaChat} onLilaChat={setLilaChat} />
          <IntegrationsSection jwt={props.jwt} spaceId={space.id} onOpenApp={props.onOpenApp} />
          {canDeleteSpace(space.role) ? <DangerSection onDelete={() => setDeleting(true)} /> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

type IdentityProps = { space: ClientWorkspace; jwt: string; name: string; rubro: string; logoUrl?: string; busy: boolean; onName: (name: string) => void; onRubro: (rubro: string) => void; onChangeLogo: () => void; onRemoveLogo: () => void; onSaved: (space: ClientWorkspace) => void; onError: (message: string) => void };

/** «Espacio»: its logo, name and trade. */
function IdentitySection(props: IdentityProps) {
  return (
    <View className="mt-3 rounded-2xl border border-outline/15 bg-surface p-4">
      <Text className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">Espacio</Text>
      <View className="mt-3 flex-row items-center gap-3">
        <SpaceLogo space={{ name: props.name.trim() || props.space.name, logoUrl: props.logoUrl }} size={56} />
        <View className="min-w-0 flex-1">
          <Text className="text-[14px] font-semibold text-on-surface">Logo del espacio</Text>
          <Text className="text-[12px] text-on-surface-variant">Una imagen cuadrada, o las iniciales del nombre.</Text>
          <View className="mt-2 flex-row gap-2">
            <Pressable testID="ajustes-cambiar-logo" disabled={props.busy} onPress={() => props.onChangeLogo()} className="min-h-[40px] justify-center rounded-xl border border-outline/25 px-3"><Text className="text-[14px] font-semibold text-on-surface">Cambiar logo</Text></Pressable>
            {props.logoUrl ? <Pressable testID="ajustes-quitar-logo" disabled={props.busy} onPress={() => props.onRemoveLogo()} className="min-h-[40px] justify-center px-2"><Text className="text-[14px] font-semibold text-on-surface-variant">Restablecer</Text></Pressable> : null}
          </View>
        </View>
      </View>
      <CameraLogoRow space={props.space} jwt={props.jwt} onSaved={props.onSaved} onError={props.onError} />
      <Text className="mb-1.5 mt-4 text-[14px] font-semibold text-on-surface">Nombre del espacio</Text>
      <TextInput testID="input-nombre-ajustes" value={props.name} onChangeText={props.onName} maxLength={NAME_MAX} className="min-h-[48px] rounded-xl border border-outline/25 bg-background px-3 text-[16px] text-on-surface" />
      <Text className="mb-1.5 mt-4 text-[14px] font-semibold text-on-surface">Rubro</Text>
      <View className="flex-row flex-wrap gap-2">
        {SPACE_RUBROS.map((option) => (
          <Pressable key={option} testID={`ajustes-rubro-${option}`} onPress={() => props.onRubro(option)} className={`min-h-[40px] justify-center rounded-xl border px-3 ${props.rubro === option ? 'border-primary bg-primary/10' : 'border-outline/20'}`}>
            <Text className={`text-[14px] font-semibold ${props.rubro === option ? 'text-primary' : 'text-on-surface'}`}>{option}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** «Avisos»: born off, like anything that reaches a person (José 06/11). */
function NoticesSection(props: { taskNotices: boolean; onTaskNotices: (value: boolean) => void; lilaChat: boolean; onLilaChat: (value: boolean) => void }) {
  return (
    <View className="mt-4 rounded-2xl border border-outline/15 bg-surface p-4">
      <Text className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">Avisos</Text>
      <View className="mt-3 flex-row items-center gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-semibold text-on-surface">Avisar a los responsables de tareas</Text>
          <Text className="mt-0.5 text-[13px] text-on-surface-variant">Les llega un aviso de Obrix al asignarles una tarea y 2 horas antes de que venza.</Text>
        </View>
        <Interruptor testID="ajustes-avisos-tareas" value={props.taskNotices} onValueChange={props.onTaskNotices} />
      </View>
      {/* José 18/12: the assistant costs and nobody pays yet, so it is born off. */}
      <View className="mt-4 flex-row items-center gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-semibold text-on-surface">Chat y voz con Obrix</Text>
          <Text className="mt-0.5 text-[13px] text-on-surface-variant">Cada persona tiene su chat con Obrix en «Apps» y le puede hablar. Tiene costo: actívalo solo donde se use.</Text>
        </View>
        <Interruptor testID="ajustes-obrix" value={props.lilaChat} onValueChange={props.onLilaChat} />
      </View>
    </View>
  );
}

type JoinProps = { code?: string; approval: boolean; busy: boolean; onNewCode: () => void; onApproval: (approval: boolean) => void };

/** «Ingreso»: the code to come in and whether an admin approves who uses it. */
function JoinSection(props: JoinProps) {
  const colors = useColores();
  return (
    <View className="mt-4 rounded-2xl border border-outline/15 bg-surface p-4">
      <Text className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">Ingreso</Text>
      <Text className="mb-2 mt-3 text-[14px] font-semibold text-on-surface">Código de ingreso</Text>
      <View className="flex-row items-center gap-3 rounded-xl bg-background p-3">
        <KeyRound size={18} color={colors.primary} />
        <Text testID="codigo-ajustes" selectable className="flex-1 font-mono text-[20px] font-bold tracking-widest text-on-surface">{props.code}</Text>
        <Pressable testID="ajustes-cambiar-codigo" disabled={props.busy} onPress={props.onNewCode} className="min-h-[40px] justify-center rounded-xl border border-outline/25 bg-surface px-3">
          <Text className="text-[14px] font-semibold text-primary">Cambiar código</Text>
        </Pressable>
      </View>
      <View className="mt-4 flex-row items-center gap-3 border-t border-outline/10 pt-4">
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-semibold text-on-surface">Aprobar a quien entre con el código</Text>
          <Text className="mt-0.5 text-[13px] text-on-surface-variant">Recibirás una solicitud cada vez que alguien nuevo use el código, antes de ver los canales.</Text>
        </View>
        <Interruptor testID="ajustes-aprobar" value={props.approval} onValueChange={props.onApproval} />
      </View>
    </View>
  );
}

/** Only for the owner (José 10/11): deleting the space opens its own confirmation. */
function DangerSection(props: { onDelete: () => void }) {
  const colors = useColores();
  return (
    <View className="mt-6 border-t border-outline/15 pt-4">
      <Text className="text-[11px] font-bold uppercase tracking-widest text-error">Zona de peligro</Text>
      <Pressable testID="ajustes-eliminar-espacio" onPress={props.onDelete} className="mt-2 min-h-[48px] flex-row items-center gap-2 self-start rounded-xl border border-error/40 px-3">
        <Trash2 size={16} color={colors.error} />
        <Text className="text-[15px] font-semibold text-error">Eliminar espacio</Text>
      </Pressable>
    </View>
  );
}
