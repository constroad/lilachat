import { useState } from 'react';
import { MapPin } from 'lucide-react-native';
import { FormRow, FormText } from '../ui/form/FormCard';

/** Where it is: a row until it is tapped, then the field in its place (prototype, 16/12). Left empty, it is the row again. */
export function PlaceRow(props: { value: string; onChange: (text: string) => void; hint: string; placeholder: string; rowTestID: string; inputTestID: string; maxLength?: number }) {
  const [writing, setWriting] = useState(false);
  const place = props.value.trim();
  if (writing) {
    return <FormText testID={props.inputTestID} Icon={MapPin} placeholder={props.placeholder} maxLength={props.maxLength} value={props.value} onChangeText={props.onChange} onBlur={() => setWriting(false)} autoFocus />;
  }
  return <FormRow testID={props.rowTestID} Icon={MapPin} title={place || 'Agregar ubicación'} detail={place ? undefined : props.hint} onPress={() => setWriting(true)} />;
}
