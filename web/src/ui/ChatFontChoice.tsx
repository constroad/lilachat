import { useState } from 'react';
import { CHAT_FONT, CHAT_FONT_CHOICES, type ChatFontChoice as Choice } from '@lilachat/shared';
import { chatFontPixels, readChatFont, saveChatFont } from './chatFont';

/** «Tamaño de la letra: Pequeña · Mediana · Grande», each «Aa» at its size (backlog 1; design `f-01-tamano-de-letra`). */
export function ChatFontChoice() {
  const [choice, setChoice] = useState<Choice>(readChatFont);
  return (
    <div role="radiogroup" aria-label="Tamaño de la letra" className="grid grid-cols-3 gap-1 rounded-[26px] bg-surface p-3">
      {CHAT_FONT_CHOICES.map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          data-testid={`letra-${value}`}
          onClick={() => {
            setChoice(value);
            saveChatFont(value);
          }}
          className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border ${choice === value ? 'border-primary bg-primary/[0.06] text-primary' : 'border-transparent text-on-surface-variant hover:bg-background'}`}
        >
          <span className="font-bold leading-none" style={{ fontSize: chatFontPixels(value).size + 3 }}>Aa</span>
          <span className="mt-1 text-[12px] font-semibold">{CHAT_FONT[value].label}</span>
        </button>
      ))}
    </div>
  );
}
