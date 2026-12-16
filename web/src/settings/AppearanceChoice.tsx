import { useState } from 'react';
import { readThemeChoice, saveThemeChoice, type ThemeChoice } from '../ui/tema';

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
  { value: 'system', label: 'Sistema' },
];

/** What the row of «Ajustes» says. */
export const themeChoiceLabel = (choice: ThemeChoice): string => OPTIONS.find((one) => one.value === choice)?.label ?? '';

/** «Apariencia: Claro · Oscuro · Sistema» (José, 21/10). */
export function AppearanceChoice() {
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice);
  return (
    <div role="radiogroup" aria-label="Apariencia" className="grid grid-cols-3 gap-1 rounded-[18px] bg-surface p-1">
      {OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          data-testid={`tema-${value}`}
          onClick={() => {
            setChoice(value);
            saveThemeChoice(value);
          }}
          className={`min-h-[44px] rounded-[14px] text-sm font-bold ${choice === value ? 'bg-primary/15 text-primary' : 'text-on-surface-variant hover:bg-background'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
