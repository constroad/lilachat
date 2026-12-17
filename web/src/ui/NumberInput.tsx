import type { InputHTMLAttributes } from 'react';
import { typedNumberText } from '@lilachat/shared';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode' | 'value' | 'onChange'> & { /** A whole number: the pad without a separator. */ integer?: boolean; value: unknown; onText: (text: string) => void };

/**
 * A number written as text. `type="number"` drops the comma in silence where the browser's language writes a
 * dot: a tray of «250,5» g was saved as 2505 (José 17/12). Comma and dot are both read when the form is checked.
 */
export function NumberInput({ integer, value, onText, ...input }: Props) {
  return <input {...input} type="text" autoComplete="off" inputMode={integer ? 'numeric' : 'decimal'} value={typeof value === 'number' || typeof value === 'string' ? value : ''} onChange={(event) => onText(typedNumberText(event.target.value))} />;
}
