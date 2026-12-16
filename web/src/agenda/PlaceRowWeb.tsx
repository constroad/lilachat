import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { FormRow, FormText } from '../ui/form/FormCard';

/** Where it is: a row until it is clicked, then the field in its place, as the app's `PlaceRow`. */
export function PlaceRowWeb(props: { value: string; onChange: (text: string) => void; hint: string; placeholder: string; rowTestId: string; inputTestId: string; maxLength?: number }) {
  const [writing, setWriting] = useState(false);
  const place = props.value.trim();
  if (writing) {
    return <FormText testId={props.inputTestId} Icon={MapPin} placeholder={props.placeholder} maxLength={props.maxLength} value={props.value} onChange={(event) => props.onChange(event.target.value)} onBlur={() => setWriting(false)} autoFocus />;
  }
  return <FormRow testId={props.rowTestId} Icon={MapPin} title={place || 'Agregar ubicación'} detail={place ? undefined : props.hint} onClick={() => setWriting(true)} />;
}
