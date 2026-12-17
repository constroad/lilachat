import { useEffect, useRef } from 'react';
import { haloScale, LIGHT_LAYERS, LIGHT_OVERFLOW, lightLayerAt, LIVE_BARS, liveBarScale, nextLight, type LightLayer } from '@lilachat/shared';
import { liveVoice, watchLiveVoice } from './liveVoice';

const LAYERS: readonly LightLayer[] = ['wide', 'core'];
const percent = (share: number) => `${share * 100}%`;
const PAINT: Record<LightLayer, string> = { wide: 'voice-light-wide', core: 'voice-light-core' };
const DARK_ENOUGH = 0.005;

/** A loop of frames only while there is light: an open chat spends nothing. */
function useLight(draw: (light: { level: number; shown: number }) => void): void {
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    let light = { level: 0, shown: 0 };
    let frame = 0;
    let before = 0;
    const step = (at: number) => {
      const { on, level } = liveVoice();
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      light = nextLight(light, level, on, before ? at - before : 0, still);
      before = at;
      if (!on && light.shown < DARK_ENOUGH) light = { level: 0, shown: 0 };
      latest.current(light);
      frame = on || light.shown > 0 ? requestAnimationFrame(step) : 0;
      if (!frame) before = 0;
    };
    const wake = () => {
      if (!frame && liveVoice().on) frame = requestAnimationFrame(step);
    };
    wake();
    const stop = watchLiveVoice(wake);
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, []);
}

/** Behind the messages, over the wallpaper. Only opacity and transform move. */
export function VoiceLight() {
  const layers = useRef<Partial<Record<LightLayer, HTMLDivElement | null>>>({});
  useLight((light) =>
    LAYERS.forEach((name) => {
      const layer = layers.current[name];
      if (!layer) return;
      const { opacity, scaleX, scaleY } = lightLayerAt(name, light);
      layer.style.opacity = String(light.shown ? opacity : 0);
      layer.style.transform = `scale(${scaleX}, ${scaleY})`;
    })
  );
  return (
    <div aria-hidden data-testid="luz-de-voz" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {LAYERS.map((name) => (
        <div
          key={name}
          ref={(element) => void (layers.current[name] = element)}
          className={`${PAINT[name]} absolute bottom-0 origin-bottom opacity-0 will-change-[transform,opacity]`}
          style={{ height: percent(LIGHT_LAYERS[name].height), left: percent(-LIGHT_OVERFLOW), right: percent(-LIGHT_OVERFLOW) }}
        />
      ))}
    </div>
  );
}

/** What has been said so far, a bar each 100 ms, the newest on the right. */
export function LiveWave() {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const draw = () => {
      const { bars } = liveVoice();
      const marks = row.current?.children;
      if (!marks) return;
      const empty = LIVE_BARS - bars.length;
      for (let index = 0; index < LIVE_BARS; index += 1) {
        const mark = marks[index] as HTMLElement;
        mark.style.opacity = index < empty ? '0' : '1';
        mark.style.transform = `scaleY(${liveBarScale(bars[index - empty] ?? 0)})`;
      }
    };
    draw();
    return watchLiveVoice(draw);
  }, []);
  return (
    <div ref={row} aria-hidden data-testid="onda-en-vivo" className="flex h-[34px] min-w-0 flex-1 items-center justify-end gap-0.5 overflow-hidden text-badge">
      {Array.from({ length: LIVE_BARS }, (_, index) => <span key={index} className="h-[30px] w-[3px] shrink-0 rounded-sm bg-current opacity-0" />)}
    </div>
  );
}

/** Behind a round button of the bar: it beats with the voice. */
export function VoiceHalo() {
  const halo = useRef<HTMLSpanElement>(null);
  useLight((light) => {
    if (halo.current) halo.current.style.transform = `scale(${haloScale(light.level)})`;
  });
  return <span ref={halo} aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-badge/40 will-change-transform" />;
}
