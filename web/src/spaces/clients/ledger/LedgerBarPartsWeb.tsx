import { countdownLabel } from '@lilachat/shared';
import { FileText, Mic, Volume2, VolumeX, X } from 'lucide-react';
import { VoiceHalo } from '../../../chat/voice/VoiceLight';
import type { PendingFile } from './useLedgerMessage';

/** The voucher waiting over the bar (as WhatsApp's preview): its picture, or a PDF's name, and the way to take it out. */
export function PendingChip({ pending, onDrop }: { pending: PendingFile; onDrop: () => void }) {
  return (
    <div data-testid="obrix-cuenta-adjunto" className="relative ml-3 mt-1 inline-flex max-w-[240px] items-center gap-2 self-start rounded-[14px] bg-surface p-1 pr-9 text-on-surface">
      {pending.thumb ? (
        <img src={pending.thumb} alt="Voucher por enviar" className="h-14 w-14 rounded-[10px] object-cover" />
      ) : (
        <span className="flex min-w-0 items-center gap-1.5 px-2 py-2 text-[13.5px] font-semibold"><FileText size={18} className="shrink-0" /><span className="truncate">{pending.file.name}</span></span>
      )}
      <button type="button" data-testid="obrix-cuenta-quitar-adjunto" aria-label="Quitar la foto" onClick={onDrop} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-on-surface text-surface"><X size={16} /></button>
    </div>
  );
}

/** The pill while a note is recorded: how long it goes, and the X that throws it away. */
export function RecordingPill({ ms, onDiscard }: { ms: number; onDiscard: () => void }) {
  return (
    <div className="flex h-12 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-full bg-surface pl-1.5 pr-4">
      <button type="button" data-testid="obrix-cuenta-cancelar-audio" aria-label="Descartar el audio" onClick={onDiscard} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-on-surface/5"><X size={22} /></button>
      <span className="relative grid h-3 w-3 shrink-0 place-items-center"><VoiceHalo /><span className="relative h-2.5 w-2.5 rounded-full bg-error" /></span>
      <span data-testid="obrix-cuenta-grabando" aria-live="polite" className="text-[15px] tabular-nums text-on-surface">{`Grabando ${countdownLabel(Math.floor(ms / 1000))}`}</span>
    </div>
  );
}

/** A line over the bar: the note being written, or why it could not go. */
export function BarNotice({ writing, notice }: { writing: string | null; notice: string | null }) {
  const said = writing ?? notice;
  if (!said) return null;
  return <p data-testid="obrix-cuenta-aviso" role={writing ? 'status' : 'alert'} className={`px-4 pt-1 text-[13px] ${writing ? 'text-on-surface-variant' : 'text-error'}`}>{said}</p>;
}

/** Obrix's voice on or off, in the window's header. */
export function VoiceToggle({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button type="button" data-testid="obrix-cuenta-voz" aria-label={muted ? 'Encender la voz de Obrix' : 'Silenciar la voz de Obrix'} aria-pressed={!muted} onClick={onToggle} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface hover:bg-on-surface/5 ${muted ? 'opacity-50' : ''}`}>
      {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
    </button>
  );
}

/** «Hey Obrix» on or off, in the window's header: honest about it (it listens only while this window is open). Off until chosen. */
export function HeyObrixChip({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button type="button" data-testid="obrix-cuenta-hey" aria-pressed={on} aria-label={on ? 'Apagar el comando «Hey Obrix»' : 'Activar el comando «Hey Obrix»'} title="Escucha solo con esta ventana abierta" onClick={onToggle} className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-bold ${on ? 'bg-badge text-on-badge' : 'bg-surface text-on-surface-variant'}`}>
      <Mic size={14} />
      Hey Obrix
    </button>
  );
}
