import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Check, Shapes, ShieldCheck } from 'lucide-react-native';
import { SPACE_RUBROS, type ClientWorkspace } from '@lilachat/shared';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormRow, FormSwitch, FormText } from '../ui/form/FormCard';
import { FormPage } from '../ui/form/FormPage';
import { Modal } from '../ui/Modal';
import { Sheet } from '../ui/Sheet';
import { SheetTitle } from '../ui/SheetMenu';
import { useColores } from '../ui/tema';
import { SpaceLogo } from './SpaceSwitcherSheet';
import { createSpace } from './spacesApi';

const NAME_MAX = 60;
const LOGO = 64;
const NAMELESS = 'Tu empresa';

/**
 * «Crea el espacio de tu empresa» (José 16/12, prototype `crear`): the name, what it does and whether an
 * admin approves who comes in with the code. Whoever creates it is the owner; the logo is the initials
 * until there is a picture.
 */
export function CreateSpaceScreen(props: { visible: boolean; jwt: string; onCreated: (space: ClientWorkspace) => void; onJoinInstead: () => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [rubro, setRubro] = useState<string>(SPACE_RUBROS[0]);
  const [choosing, setChoosing] = useState(false);
  const [approval, setApproval] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const clean = name.trim();

  useEffect(() => {
    if (!props.visible) return;
    setName('');
    setRubro(SPACE_RUBROS[0]);
    setApproval(true);
    setError('');
  }, [props.visible]);

  const create = async () => {
    if (!clean || busy) return;
    setBusy(true);
    const response = await createSpace(props.jwt, { name: clean, rubro, joinPolicy: approval ? 'approval' : 'open' });
    setBusy(false);
    if (!response.ok) return setError(response.message ?? 'No se pudo crear el espacio.');
    props.onCreated(response.data.workspace);
  };

  const footer = (
    <>
      <FormError testID="error-crear-espacio" centered text={error} />
      <Cta testID="btn-crear-espacio" label={busy ? 'Creando…' : 'Crear espacio'} disabled={!clean} busy={busy} onPress={() => void create()} />
    </>
  );
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={() => !clean && props.onClose()}>
      <FormPage
        testID="pantalla-crear-espacio"
        backTestID="crear-espacio-cerrar"
        onBack={props.onClose}
        actions={<TextLink testID="crear-espacio-unirme" tone="accent" label="Unirme con código" onPress={props.onJoinInstead} />}
        title="Crea el espacio de tu empresa"
        subtitle="Serás el dueño. Lo personal de cada miembro no se ve aquí."
        footer={footer}
      >
        <FormCard>
          <View className="min-h-[104px] flex-row items-center gap-4 px-4">
            <SpaceLogo space={{ name: clean || NAMELESS }} size={LOGO} />
            <View className="min-w-0 flex-1">
              <Text numberOfLines={2} className={`text-[19px] font-bold ${clean ? 'text-on-surface' : 'text-on-surface-variant'}`}>{clean || NAMELESS}</Text>
              <Text className="text-[14px] text-on-surface-variant">El logo son sus iniciales</Text>
            </View>
          </View>
        </FormCard>
        <FormCard>
          <FormText
            big
            testID="input-nombre-espacio"
            value={name}
            maxLength={NAME_MAX}
            autoCapitalize="words"
            placeholder="Nombre de la empresa"
            onChangeText={(value) => {
              setName(value);
              setError('');
            }}
          />
          <FormRow testID="btn-rubro" Icon={Shapes} title="Rubro" value={rubro} onPress={() => setChoosing(true)} />
          <FormSwitch testID="sw-aprobar-ingreso" Icon={ShieldCheck} title="Aprobar a quien entre con el código" detail="Recibes una solicitud antes de que vea los canales." value={approval} onChange={setApproval} />
        </FormCard>
      </FormPage>
      <RubroSheet
        visible={choosing}
        chosen={rubro}
        onClose={() => setChoosing(false)}
        onChoose={(option) => {
          setRubro(option);
          setChoosing(false);
        }}
      />
    </Modal>
  );
}

function RubroSheet(props: { visible: boolean; chosen: string; onChoose: (rubro: string) => void; onClose: () => void }) {
  const colors = useColores();
  return (
    <Sheet visible={props.visible} onClose={props.onClose} tone="background" dragArea="handle" maxHeight="85%" testID="hoja-rubros">
      <View className="px-5"><SheetTitle>Rubro</SheetTitle></View>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 4 }}>
        <FormCard>
          {SPACE_RUBROS.map((option) => (
            <Pressable key={option} testID={`rubro-${option}`} accessibilityRole="radio" accessibilityState={{ selected: option === props.chosen }} onPress={() => props.onChoose(option)} android_ripple={{ color: colors.outline }} className="min-h-[54px] flex-row items-center px-5">
              <Text className={`flex-1 text-[16px] font-semibold ${option === props.chosen ? 'text-primary' : 'text-on-surface'}`}>{option}</Text>
              {option === props.chosen ? <Check size={20} color={colors.primary} /> : null}
            </Pressable>
          ))}
        </FormCard>
      </ScrollView>
    </Sheet>
  );
}
