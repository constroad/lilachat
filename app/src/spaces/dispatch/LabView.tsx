import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { Camera, CheckCircle2, Circle } from 'lucide-react-native';
import { labOrdersOf, labOrdersToFill, labTarget, showsCompany, toggleOrder, type DeskState, type DispatchDesk, type DispatchPlace, type LabDay, type LabOrder } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { copyOf, shoot, uploadOf } from './dispatchApi';
import { CARD, CompanyMark, DIVIDER, MainButton, MUTED, SoftButton } from './dispatchPieces';
import { EvidenceViewer } from './EvidenceViewer';
import { FileTile, PendingTile, TILE_GAP, tileSize } from './FileTiles';
import { DispatchSheet, Scroller } from './UnitSheets';
import { isVideoSource, uriOf, type EvidenceSource } from './uploadShelf';

type Props = { desk: DispatchDesk; place: DispatchPlace; state: DeskState; bottom: number };
type Taken = { source: EvidenceSource; start: string[] };
const PHOTO_SHARE = 0.26;
const lineOf = (order: LabOrder) => [order.mix, order.site].filter(Boolean).join(' · ');

/** One photo can belong to several orders of the day (prototype `labto`). */
function WhichOrders({ desk, place, lab, taken, onAnother, onClose }: Pick<Props, 'desk' | 'place'> & { lab: LabDay; taken: Taken; onAnother: () => void; onClose: () => void }) {
  const colors = useColores();
  const { height } = useWindowDimensions();
  const [chosen, setChosen] = useState(taken.start);
  const save = () => {
    void copyOf(taken.source).then((source) => desk.upload(uploadOf(place, source, false), labTarget(chosen)));
    onClose();
  };
  return (
    <DispatchSheet title="¿A qué pedidos va?" testID="hoja-pedidos-laboratorio" onClose={onClose}>
      <Scroller>
        {isVideoSource(taken.source) ? null : <Image accessibilityLabel="Foto de laboratorio" source={{ uri: uriOf(taken.source) }} contentFit="contain" style={{ width: '100%', height: height * PHOTO_SHARE, borderRadius: 22, backgroundColor: colors.surface }} />}
        <View className={CARD}>
          {labOrdersToFill(lab).map((order, index) => {
            const on = chosen.includes(order.id);
            const Mark = on ? CheckCircle2 : Circle;
            return (
              <Pressable key={order.id} testID={`pedido-${order.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setChosen(toggleOrder(chosen, order.id))} className={`min-h-[66px] flex-row items-center gap-3 px-[18px] ${index ? DIVIDER : ''}`}>
                <Mark size={26} color={on ? colors.primary : colors['on-surface-variant']} />
                <View className="min-w-0 flex-1"><Text numberOfLines={1} className="text-[17px] font-bold text-on-surface">{order.client}</Text><Text numberOfLines={1} className={`text-[14px] ${MUTED}`}>{lineOf(order)}</Text></View>
              </Pressable>
            );
          })}
        </View>
      </Scroller>
      <View className="mt-3 flex-row"><MainButton testID="guardar-en-pedidos" disabled={!chosen.length} label={chosen.length > 1 ? `Guardar en ${chosen.length} pedidos` : 'Guardar'} onPress={save} /></View>
      <View className="mt-2"><SoftButton testID="tomarla-otra-vez" label="Tomarla otra vez" onPress={onAnother} /></View>
    </DispatchSheet>
  );
}

function OrderPhotos({ desk, lab, state, order, size, onAdd, onOpen }: { desk: DispatchDesk; lab: LabDay; state: DeskState; order: LabOrder; size: number; onAdd: (() => void) | null; onOpen: (at: number) => void }) {
  const colors = useColores();
  const company = lab.companies.find((one) => one.id === order.companyId);
  const waiting = state.uploads.filter((one) => labOrdersOf(one.dispatchId)?.includes(order.id));
  return (
    <View className={`${CARD} gap-3 p-3.5`}>
      <View className="flex-row items-center gap-2.5 px-1"><View className="min-w-0 flex-1"><Text numberOfLines={1} className="text-[17px] font-bold text-on-surface">{order.client}</Text><Text numberOfLines={1} className={`text-[13px] ${MUTED}`}>{lineOf(order)}</Text></View>{company && showsCompany(lab) ? <CompanyMark company={company} /> : null}</View>
      {size ? (
        <View className="flex-row flex-wrap" style={{ gap: TILE_GAP }}>
          {order.files.map((file, index) => <FileTile key={file.id} file={file} at={index + 1} size={size} desk={desk} removable={onAdd !== null} onOpen={() => onOpen(index)} />)}
          {waiting.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} size={size} />)}
          {onAdd ? <Pressable testID={`agregar-${order.id}`} onPress={onAdd} style={{ width: size, height: size }} className="items-center justify-center gap-1.5 rounded-[22px] bg-surface-variant"><Camera size={24} color={colors.primary} /><Text className="text-[14px] font-bold text-primary">Agregar</Text></Pressable> : null}
          {onAdd || order.files.length ? null : <Text className={`px-1 text-[14px] ${MUTED}`}>Todavía sin fotos.</Text>}
        </View>
      ) : null}
    </View>
  );
}

/** «Fotos de laboratorio» by order of the day (prototype `lab`). */
export function LabView({ desk, place, state, bottom }: Props) {
  const colors = useColores();
  const [taken, setTaken] = useState<Taken | null>(null);
  const [viewing, setViewing] = useState<{ orderId: string; at: number } | null>(null);
  const [width, setWidth] = useState(0);
  const { lab, day, notice } = state;
  useEffect(() => {
    void desk.loadLab();
  }, [desk, day]);
  if (!lab) return notice?.failed ? <View className="p-4"><SoftButton testID="laboratorio-reintentar" label="Volver a leer" onPress={() => void desk.loadLab()} /></View> : <View testID="laboratorio-cargando" className="gap-3 px-4"><View className={`${CARD} h-40 opacity-60`} /><View className={`${CARD} h-40 opacity-60`} /></View>;
  const fillable = labOrdersToFill(lab).map((order) => order.id);
  const take = (start: string[]) => void shoot(desk, 'laboratory').then((source) => source && setTaken({ source, start }));
  const opened = viewing ? lab.orders.find((order) => order.id === viewing.orderId) : undefined;
  return (
    <>
      <ScrollView testID="laboratorio" className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <Text className={`px-2 text-[14px] ${MUTED}`}>Toma la foto y después eliges a qué pedidos va.</Text>
        {lab.orders.map((order) => <OrderPhotos key={order.id} desk={desk} lab={lab} state={state} order={order} size={tileSize(Math.max(0, width - 60))} onAdd={fillable.includes(order.id) ? () => take([order.id]) : null} onOpen={(at) => setViewing({ orderId: order.id, at })} />)}
        {lab.orders.length ? null : <Text className={`py-8 text-center text-[14px] ${MUTED}`}>No hay pedidos este día.</Text>}
      </ScrollView>
      {fillable.length ? <View className="flex-row px-4 pt-2" style={{ paddingBottom: bottom + 12 }}><MainButton testID="tomar-foto-laboratorio" label="Tomar foto" icon={<Camera size={22} color={colors['on-primary']} />} onPress={() => take(fillable.length === 1 ? fillable : [])} /></View> : null}
      {taken ? <WhichOrders key={uriOf(taken.source)} desk={desk} place={place} lab={lab} taken={taken} onAnother={() => take(taken.start)} onClose={() => setTaken(null)} /> : null}
      {opened?.files.length && viewing ? <EvidenceViewer desk={desk} files={opened.files} at={Math.min(viewing.at, opened.files.length - 1)} canRemove canWrite={fillable.includes(opened.id)} onMove={(at) => setViewing({ ...viewing, at })} onClose={() => setViewing(null)} /> : null}
    </>
  );
}
