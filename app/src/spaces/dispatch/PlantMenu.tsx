import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowLeft, Droplet, Factory, FlaskConical, Search, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import { matchTrucks, showsCompany, type DeskState, type DispatchDesk, type PlantDispatch } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { CARD, CompanyMark, DIVIDER, MUTED } from './dispatchPieces';
import { DispatchSheet, Finder, PlantSheet, QuestionSheet, Scroller, TruckBadge } from './UnitSheets';

type Step = 'menu' | 'cubication' | 'plant' | 'cancel';
type Props = { desk: DispatchDesk; state: DeskState; dispatch: PlantDispatch | null; canWrite: boolean; onPage: (page: PlantPage) => void; onClose: () => void };
/** What opens as a page of its own inside «Despachos». */
export type PlantPage = 'lab' | 'tanks';

/** «Consultar cubicaje»: every company's fleet, without touching the queue. */
function Cubication({ desk, state, onClose }: Pick<Props, 'desk' | 'state' | 'onClose'>) {
  const [typed, setTyped] = useState('');
  const { queue } = state;
  useEffect(() => {
    void desk.loadEveryOptions();
  }, [desk]);
  const groups = (queue?.companies ?? []).map((company) => ({ company, trucks: matchTrucks(state.options[company.id]?.trucks ?? [], typed) })).filter((group) => group.trucks.length);
  return (
    <DispatchSheet title="Consultar cubicaje" testID="hoja-cubicaje" typing onClose={onClose}>
      <View className="gap-3">
        <Finder testID="consultar-placa" capitals value={typed} placeholder="Buscar placa…" onChange={setTyped} />
        <Scroller>
          {groups.map(({ company, trucks }) => (
            <View key={company.id} className={CARD}>
              {queue && showsCompany(queue) ? <View className="px-[18px] pt-3"><CompanyMark company={company} /></View> : null}
              {trucks.map((truck) => <View key={truck.id} className="min-h-[58px] flex-row items-center px-[18px]"><Text className="flex-1 text-[18px] font-bold text-on-surface">{truck.plate}</Text><TruckBadge {...truck} /></View>)}
            </View>
          ))}
          {groups.length ? null : <Text className={`py-4 text-center text-[14px] ${MUTED}`}>No hay placas que mostrar.</Text>}
        </Scroller>
      </View>
    </DispatchSheet>
  );
}

function MenuRow(props: { testID: string; Icon: LucideIcon; title: string; line?: string; danger?: boolean; first?: boolean; onPress: () => void }) {
  const colors = useColores();
  const ink = props.danger ? colors.error : colors['on-surface'];
  return (
    <Pressable testID={props.testID} onPress={props.onPress} className={`min-h-[66px] flex-row items-center gap-3 px-4 ${props.first ? '' : DIVIDER}`}>
      <View className={`h-11 w-11 items-center justify-center rounded-full ${props.danger ? 'bg-error/10' : 'bg-surface-variant'}`}><props.Icon size={20} color={ink} /></View>
      <View className="min-w-0 flex-1"><Text className={`text-[16px] font-bold ${props.danger ? 'text-error' : 'text-on-surface'}`}>{props.title}</Text>{props.line ? <Text numberOfLines={1} className={`text-[14px] ${MUTED}`}>{props.line}</Text> : null}</View>
    </Pressable>
  );
}

/** «Acciones de planta» (prototype `acc`). Starting and ending the production are on each company's row of the queue. */
export function PlantMenu({ desk, state, dispatch, canWrite, onPage, onClose }: Props) {
  const [step, setStep] = useState<Step>('menu');
  const options = dispatch ? state.options[dispatch.company.id] : undefined;
  const going = canWrite && dispatch?.state === 'progress';
  if (step === 'cubication') return <Cubication desk={desk} state={state} onClose={onClose} />;
  if (step === 'plant' && dispatch && options) return <PlantSheet desk={desk} dispatch={dispatch} options={options} onClose={onClose} />;
  if (step === 'cancel') return <QuestionSheet title="¿Cancelar despacho?" text="Se reinician transporte, conductor y temperatura. El viaje vuelve a la cola." confirm="Cancelar despacho" testID="confirmar-cancelar" busy={Boolean(state.busy)} onConfirm={() => void desk.cancel().then(onClose)} onClose={onClose} />;
  return (
    <DispatchSheet title="Acciones de planta" testID="hoja-acciones-de-planta" onClose={onClose}>
      <View className={CARD}>
        <MenuRow first testID="accion-laboratorio" Icon={FlaskConical} title="Fotos de laboratorio" line="Registro por pedido del día" onPress={() => onPage('lab')} />
        <MenuRow testID="accion-cubicaje" Icon={Search} title="Consultar cubicaje" line="Buscar placa y ver m³ sin tocar la cola" onPress={() => setStep('cubication')} />
        {going && options?.plants.length ? <MenuRow testID="accion-planta" Icon={Factory} title="Planta de despacho" line={dispatch.plant ? `Actual: ${dispatch.plant.name}` : 'Sin elegir'} onPress={() => setStep('plant')} /> : null}
        {state.queue?.companies.some((company) => company.tanks) ? <MenuRow testID="accion-tanques" Icon={Droplet} title="Ver tanques" line="Niveles y cálculo de aditivo" onPress={() => onPage('tanks')} /> : null}
        {dispatch ? <MenuRow testID="accion-volver" Icon={ArrowLeft} title="Volver a la cola" onPress={() => { onClose(); desk.close(); }} /> : null}
        {going ? <MenuRow danger testID="accion-cancelar" Icon={TriangleAlert} title="Cancelar despacho" line="Reinicia los datos del viaje" onPress={() => setStep('cancel')} /> : null}
      </View>
    </DispatchSheet>
  );
}
