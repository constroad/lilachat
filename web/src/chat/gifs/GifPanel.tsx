import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Search } from 'lucide-react';
import { GIF_SUGGESTIONS, type GifResult, type MessageTarget } from '@lilachat/shared';
import { newGifKey, searchGifs, sendGif } from './gifsApi';
import { addGifInFlight, removeGifInFlight } from './gifsInFlight';
import { riseOf } from '../stickers/panelMotion';

/** After the server answered, the pending bubble waits this much for the real one before going. */
const HANDOVER_MS = 5_000;

const SEARCH_DEBOUNCE_MS = 400;
const PAGE = 24;
/** «Tendencias» is the empty search: GIPHY's trending. */
const CHIPS = [{ label: 'Tendencias', q: '' }, ...GIF_SUGGESTIONS.map((label) => ({ label, q: label }))];

function useGifSearch(jwt: string, q: string) {
  const [gifs, setGifs] = useState<GifResult[] | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);
  const load = useCallback(async (offset: number) => {
    if (loading.current) return;
    loading.current = true;
    const result = await searchGifs(jwt, q, offset);
    loading.current = false;
    if (!result.ok) return setFailed(true);
    setFailed(false);
    setGifs((before) => (offset === 0 ? result.data.gifs : [...(before ?? []), ...result.data.gifs]));
  }, [jwt, q]);
  useEffect(() => {
    setGifs(null);
    const timer = window.setTimeout(() => void load(0), q ? SEARCH_DEBOUNCE_MS : 0);
    return () => window.clearTimeout(timer);
  }, [load, q]);
  return { gifs, failed, more: () => gifs && gifs.length % PAGE === 0 && void load(gifs.length) };
}

/**
 * The «GIF» tab of the panel on the web, like the app's (backlog 37; design
 * `g-01-panel-gif-giphy`): search, suggestion chips, a grid of moving
 * previews and «Powered by GIPHY». A click sends it.
 */
export function GifPanel(props: { jwt: string; chatId: string; /** An answer or a thread reply (José 10/11). */ target?: MessageTarget; onSent?: () => void; /** José 27/11 (design sa-04): a sticker with sound from this GIF. */ onSoundSticker?: (gif: GifResult) => void; notice?: string }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { gifs, failed, more } = useGifSearch(props.jwt, text.trim());
  const send = async (gif: GifResult) => {
    setError(null);
    const clientKey = newGifKey();
    // In the chat at once, as GIPHY's preview «sending» (22/10): the server takes a few seconds to store it.
    addGifInFlight(props.chatId, clientKey, gif, props.target);
    const result = await sendGif(props.jwt, props.chatId, gif.id, clientKey, props.target);
    if (!result.ok) {
      removeGifInFlight(clientKey);
      return setError(result.message);
    }
    props.onSent?.();
    // The conversation already drops it when the real message arrives; this only tidies up.
    window.setTimeout(() => removeGifInFlight(clientKey), HANDOVER_MS);
  };
  return (
    <div data-testid="panel-gif" className="flex h-full min-h-0 flex-col">
      {/* One UI (José 15/12, prototype `.srch`): a round 44 search on the surface, then `.fc` chips. */}
      <label className="mb-2.5 flex h-11 shrink-0 items-center gap-2 rounded-full bg-surface px-3.5 text-on-surface-variant">
        <Search size={20} />
        <input data-testid="buscar-gif" value={text} onChange={(event) => setText(event.target.value)} placeholder="Buscar GIF" className="min-w-0 flex-1 bg-transparent text-[14px] text-on-surface outline-none placeholder:text-on-surface-variant" />
      </label>
      <div className="flex shrink-0 gap-2 overflow-x-auto pb-2.5 [scrollbar-width:none]">
        {CHIPS.map((chip) => (
          <button key={chip.label} type="button" data-testid={`chip-gif-${chip.label}`} aria-pressed={text.trim() === chip.q} onClick={() => setText(chip.q)} className={`h-[34px] shrink-0 rounded-full border px-[13px] text-[13px] font-bold ${text.trim() === chip.q ? 'border-on-surface bg-on-surface text-background' : 'border-outline/25 text-on-surface hover:bg-surface'}`}>
            {chip.label}
          </button>
        ))}
      </div>
      {error || props.notice ? <p role="alert" className="px-4 pb-1 text-[13px] text-error">{error || props.notice}</p> : null}
      <div className="min-h-0 flex-1 overflow-y-auto" onScroll={(event) => event.currentTarget.scrollTop + event.currentTarget.clientHeight >= event.currentTarget.scrollHeight - 80 && more()}>
        {gifs === null ? (
          failed ? <p className="p-4 text-center text-[13px] text-on-surface-variant">GIPHY no respondió. Inténtalo de nuevo.</p> : <div className="h-24 animate-pulse rounded-2xl bg-surface" />
        ) : gifs.length === 0 ? (
          <p className="p-4 text-center text-[13px] text-on-surface-variant">No encontramos GIF con eso.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 pb-2">
            {/* One UI (prototype `.gifs`): two columns, 96 tall, radius 16; the first ten rise when they appear. */}
            {gifs.map((gif, index) => {
              const rise = riseOf(index);
              return (
              <div key={gif.id} className={`group/gif relative ${rise.className}`} style={rise.style}>
                <button type="button" data-testid={`gif-${gif.id}`} title={gif.title || 'GIF'} onClick={() => void send(gif)} className="block w-full overflow-hidden rounded-2xl bg-surface transition-transform active:scale-[.975]">
                  <img src={gif.sharpUrl ?? gif.previewUrl} alt={gif.title || 'GIF'} loading="lazy" className="h-24 w-full object-cover" />
                </button>
                {props.onSoundSticker ? <SoundStickerButton gif={gif} onPick={props.onSoundSticker} /> : null}
              </div>
              );
            })}
          </div>
        )}
      </div>
      <p className="pb-0.5 pt-2 text-center text-[11px] font-bold text-on-surface-variant">Powered by GIPHY</p>
    </div>
  );
}

/** «+ Sonido» on a GIF (design sa-04; One UI prototype `.snd`): a dark pill always in sight, white extra bold 11. */
function SoundStickerButton({ gif, onPick }: { gif: GifResult; onPick: (gif: GifResult) => void }) {
  return (
    <button type="button" data-testid={`sticker-sonido-${gif.id}`} title="Sticker con sonido" aria-label="Sticker con sonido" onClick={() => onPick(gif)} className="absolute bottom-1.5 right-1.5 flex h-6 items-center gap-0.5 rounded-full bg-black/65 px-2 text-[11px] font-extrabold text-white transition-transform hover:bg-black/80 active:scale-90">
      <Mic size={11} /> + Sonido
    </button>
  );
}
