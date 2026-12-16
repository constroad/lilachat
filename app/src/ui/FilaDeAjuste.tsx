import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useColores } from './tema';

/** El círculo del ícono (dp) y el aire a su derecha. */
const ICON_SIZE = 36;
const ICON_GAP = 12;
const SIDE_MARGIN = 16;
/** Desde el borde de la fila hasta el texto: lo que se despliega debajo se alinea acá. */
export const TEXT_INDENT = ICON_SIZE + ICON_GAP;
/** La línea entre filas arranca donde arranca el texto, como Android y WhatsApp. */
const DIVIDER_INDENT = SIDE_MARGIN + TEXT_INDENT;

/**
 * Un bloque de ajustes: UNA tarjeta con las filas separadas por una línea fina
 * (auditoría §48). Antes cada fila era su propia tarjeta con borde, y la
 * pantalla se leía como una pila de cajas sueltas.
 *
 * Since 16/12, the prototype's card: 26 of radius, no border.
 *
 * Las filas tienen que ser elementos que SIEMPRE dibujan algo: un hijo que
 * devuelve `null` deja una línea de más. Lo condicional se decide acá afuera.
 */
export function GrupoDeAjustes({ children, testID }: { children: ReactNode; testID?: string }) {
  const filas = Children.toArray(children);
  return (
    <View testID={testID} className="overflow-hidden rounded-[26px] bg-surface">
      {filas.map((fila, indice) => (
        <Fragment key={indice}>
          {indice > 0 ? <View className="h-px bg-outline/10" style={{ marginLeft: DIVIDER_INDENT }} /> : null}
          {fila}
        </Fragment>
      ))}
    </View>
  );
}

type PropsDeFila = {
  testID?: string;
  icono: LucideIcon;
  titulo: string;
  detalle?: string;
  detalleTestID?: string;
  /** `peligro`: cerrar sesión, lo que no se deshace. `alerta`: algo pide atención. */
  tono?: 'normal' | 'alerta' | 'peligro';
  onPress?: () => void;
  deshabilitada?: boolean;
  /** What it is set to, at the right before the arrow («Claro», «Mediana»): read without opening it. */
  valor?: string;
  /** Un interruptor, un spinner. Sin esto y con `onPress`, va la flecha. */
  derecha?: ReactNode;
  /** Lo que se despliega dentro de la misma fila (el texto de la auto-respuesta). */
  children?: ReactNode;
};

/** Una fila de ajuste: ícono en su círculo, título, detalle y lo de la derecha. */
export function FilaDeAjuste(props: PropsDeFila) {
  const colores = useColores();
  const conTono = props.tono === 'peligro' || props.tono === 'alerta';
  const contenido = (
    <>
      <View className="min-h-[40px] flex-row items-center" style={{ gap: ICON_GAP }}>
        <View
          style={{ width: ICON_SIZE, height: ICON_SIZE }}
          className={`items-center justify-center rounded-full ${conTono ? 'bg-error/10' : 'bg-primary/10'}`}
        >
          <props.icono size={20} color={conTono ? colores.error : colores.primary} />
        </View>
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className={`text-[16px] font-semibold ${props.tono === 'peligro' ? 'text-error' : 'text-on-surface'}`}>
            {props.titulo}
          </Text>
          {props.detalle ? (
            <Text testID={props.detalleTestID} className="text-[13px] leading-[18px] text-on-surface-variant">
              {props.detalle}
            </Text>
          ) : null}
        </View>
        {props.valor ? <Text numberOfLines={1} className="max-w-[45%] text-[14px] text-on-surface-variant">{props.valor}</Text> : null}
        {props.derecha ?? (props.onPress ? <ChevronRight size={20} color={colores['on-surface-variant']} /> : null)}
      </View>
      {props.children}
    </>
  );
  const marco = 'min-h-[58px] justify-center px-4 py-2';
  if (!props.onPress) {
    return (
      <View testID={props.testID} className={marco}>
        {contenido}
      </View>
    );
  }
  return (
    <Pressable
      testID={props.testID}
      onPress={props.onPress}
      disabled={props.deshabilitada}
      android_ripple={{ color: colores.outline }}
      className={`${marco} ${props.deshabilitada ? 'opacity-50' : ''}`}
    >
      {contenido}
    </Pressable>
  );
}
