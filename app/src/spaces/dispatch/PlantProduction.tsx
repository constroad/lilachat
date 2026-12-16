import { useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { Factory, Play } from 'lucide-react-native';
import { productionView, tellProduction, type DispatchDesk, type DispatchPlace, type QueueCompany } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { keepPhoto, shoot } from './dispatchApi';
import { CompanyMark, DIVIDER, MainButton, MUTED, SoftButton } from './dispatchPieces';
import { DispatchSheet } from './UnitSheets';
import { uriOf, type EvidenceSource } from './uploadShelf';

const PHOTO_SHARE = 0.38;
type Props = { desk: DispatchDesk; place: DispatchPlace; company: QueueCompany; named: boolean; onClose: () => void };

/** The photo, looked at before everybody in the plant's group gets it (prototype `inicio`). */
function StartSheet({ desk, place, company, named, photo, onAnother, onClose }: Props & { photo: EvidenceSource; onAnother: () => void }) {
  const colors = useColores();
  const { height } = useWindowDimensions();
  const [sending, setSending] = useState(false);
  const tell = async () => {
    const kept = await keepPhoto(place, photo);
    if ('photoId' in kept) return tellProduction(desk, company.id, { start: true, photoId: kept.photoId });
    desk.say({ message: kept.message, failed: true });
    return false;
  };
  const send = () => {
    setSending(true);
    void tell().catch(() => false).then((done) => (done ? onClose() : setSending(false)));
  };
  return (
    <DispatchSheet title="Iniciar producción" testID="hoja-iniciar-produccion" onClose={onClose}>
      <View className="gap-3">
        {named ? <View className="px-2"><CompanyMark company={company} /></View> : null}
        <Image accessibilityLabel="Foto de la planta" source={{ uri: uriOf(photo) }} contentFit="contain" style={{ width: '100%', height: height * PHOTO_SHARE, borderRadius: 22, backgroundColor: colors.surface }} />
        <View className="flex-row"><MainButton testID="avisar-inicio" disabled={sending} label={sending ? 'Enviando…' : 'Enviar aviso'} onPress={send} /></View>
        <SoftButton testID="tomarla-otra-vez" disabled={sending} label="Tomarla otra vez" onPress={onAnother} />
      </View>
    </DispatchSheet>
  );
}

function EndSheet({ desk, company, named, onClose }: Omit<Props, 'place'>) {
  return (
    <DispatchSheet title="Fin de producción" testID="hoja-terminar-produccion" onClose={onClose}>
      {named ? <View className="px-2 pb-2"><CompanyMark company={company} /></View> : null}
      <Text className={`px-2 pb-4 text-[15px] leading-6 ${MUTED}`}>Se avisa al grupo de planta con las tareas de cierre: limpieza, poza, mediciones de tanques e informes.</Text>
      <View className="flex-row gap-2.5"><View className="flex-1"><SoftButton testID="volver-sin-avisar" label="Volver" onPress={onClose} /></View><View className="flex-[1.4] flex-row"><MainButton testID="avisar-fin" label="Enviar aviso" disabled={Boolean(desk.state.busy)} onPress={() => void tellProduction(desk, company.id, { start: false }).then((done) => done && onClose())} /></View></View>
    </DispatchSheet>
  );
}

/** How a company's production stands, and its next step in sight (prototype `cola`). It can end without having started here: the public page starts it too. */
export function Production({ desk, place, company, named, first, today }: Omit<Props, 'onClose'> & { first: boolean; today: boolean }) {
  const colors = useColores();
  const [photo, setPhoto] = useState<EvidenceSource | null>(null);
  const [ending, setEnding] = useState(false);
  const { title, detail, running, canStart, canEnd } = productionView(company, today);
  const Icon = running ? Play : Factory;
  const take = () => void shoot(desk, 'production').then((taken) => taken && setPhoto(taken));
  return (
    <View className={`gap-2.5 px-4 py-3 ${first ? '' : DIVIDER}`}>
      <View className="flex-row items-center gap-3">
        <View className={`h-11 w-11 items-center justify-center rounded-full ${running ? 'bg-primary/10' : 'bg-surface-variant'}`}><Icon size={20} color={running ? colors.primary : colors['on-surface']} /></View>
        <View className="min-w-0 flex-1"><Text className="text-[16px] font-bold text-on-surface">{title}</Text>{detail ? <Text numberOfLines={1} className={`text-[13px] ${MUTED}`}>{detail}</Text> : null}</View>
        {named ? <CompanyMark company={company} /> : null}
      </View>
      {canEnd ? (
        <View className="flex-row gap-2">
          {canStart ? <View className="flex-[1.4] flex-row"><MainButton testID={`comenzar-produccion-${company.id}`} label="Comenzar" onPress={take} /></View> : null}
          <View className="flex-1"><SoftButton testID={`terminar-produccion-${company.id}`} label="Terminar" onPress={() => setEnding(true)} /></View>
        </View>
      ) : null}
      {photo ? <StartSheet desk={desk} place={place} company={company} named={named} photo={photo} onAnother={take} onClose={() => setPhoto(null)} /> : null}
      {ending ? <EndSheet desk={desk} company={company} named={named} onClose={() => setEnding(false)} /> : null}
    </View>
  );
}
