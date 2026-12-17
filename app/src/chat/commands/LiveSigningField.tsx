import { type RefObject } from 'react';
import { Text, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { signingPlaceLine, type GeoPoint } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { SelfieRing, type SelfieHandle } from '../camara/SelfieRing';
import { SigningHour } from './SigningHour';
import { usePlaceName, type PlaceLookup } from './usePlaceName';

const SELFIE = 232;
/** Room at the sides on a narrow sheet. */
const SELFIE_SHARE = 0.8;

type Props = { selfie: RefObject<SelfieHandle | null>; label: string; width: number; location: GeoPoint | null; onPlace?: PlaceLookup; error?: string; testID?: string };

/** The selfie of a signing inside a form (pending 94): the round camera, the hour and the place of now. The form's button takes the photo. */
export function LiveSigningField(props: Props) {
  const colors = useColores();
  const place = usePlaceName(props.location, props.onPlace);
  return (
    <View testID={props.testID}>
      <Text className="mb-1.5 text-[11px] font-bold uppercase tracking-[1.5px] text-on-surface-variant">{props.label}</Text>
      <View className="items-center gap-2">
        <SelfieRing ref={props.selfie} testID="selfie-en-vivo" size={Math.min(SELFIE, props.width * SELFIE_SHARE)} />
        <SigningHour />
        <View className="flex-row items-center gap-1.5 px-3">
          <MapPin size={18} color={colors['on-surface-variant']} />
          <Text className="flex-shrink text-center text-[15px] text-on-surface-variant">{signingPlaceLine(props.location, place)}</Text>
        </View>
      </View>
      {props.error ? <Text className="mt-1 text-[13px] text-error">{props.error}</Text> : null}
    </View>
  );
}
