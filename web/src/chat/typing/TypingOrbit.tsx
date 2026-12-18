import { useEffect, useRef } from 'react';
import { cssEasing, ORBIT, ORBIT_MS, ORBIT_TURNS, orbitAt, orbitFrames } from '@lilachat/shared';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const BOX = { width: 22, height: 14 };

/**
 * The three dots of «está escribiendo» (CHAT-MOTION e, `shared/typingOrbit`): one dot 200 ms after, opening into three,
 * then the ring that turns, never endless (`ORBIT_TURNS`). Reduced motion: the three dots still. The APK twin draws the
 * same `dotAt` on its UI thread.
 */
export function TypingOrbit({ className = 'bg-on-surface-variant' }: { /** The dots' colour, a token class. */ className?: string }) {
  const ring = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const dots = [...(ring.current?.children ?? [])] as HTMLElement[];
    if (reducedMotion() || typeof dots[0]?.animate !== 'function') return undefined;
    const dance = dots.flatMap((dot, index) => {
      const rest = orbitFrames(index)[0]!;
      const open = dot.animate([{ transform: 'translate(0, 0) scale(1)', opacity: 0 }, { transform: 'translate(0, 0) scale(1)', opacity: 1, offset: ORBIT.in / (ORBIT.in + ORBIT.split) }, { ...rest, opacity: 1 }], { duration: ORBIT.in + ORBIT.split, easing: cssEasing('decelerate'), fill: 'backwards' });
      const turns = dot.animate(orbitFrames(index), { duration: ORBIT_MS, iterations: ORBIT_TURNS, delay: ORBIT.in + ORBIT.split });
      return [open, turns];
    });
    return () => dance.forEach((animation) => animation.cancel());
  }, []);
  return (
    <span ref={ring} aria-hidden className="relative block shrink-0" style={BOX}>
      {[0, 1, 2].map((index) => {
        const { x, y, scale } = orbitAt(index, 0);
        return <span key={index} className={`absolute left-1/2 top-1/2 rounded-full ${className}`} style={{ width: ORBIT.dot, height: ORBIT.dot, margin: -ORBIT.dot / 2, transform: `translate(${x}px, ${y}px) scale(${scale})` }} />;
      })}
    </span>
  );
}

/** The word beside the dots: it fades in and rises 4 dp, 300 ms after the dot (`typingWordAt`). */
export function useWordRise<T extends HTMLElement>(delay = ORBIT.in + ORBIT.wordDelay) {
  const word = useRef<T>(null);
  useEffect(() => {
    if (reducedMotion() || typeof word.current?.animate !== 'function') return undefined;
    const rise = word.current.animate([{ opacity: 0, transform: `translateY(${ORBIT.rise}px)` }, { opacity: 1, transform: 'none' }], { duration: ORBIT.word, delay, easing: cssEasing('decelerate'), fill: 'backwards' });
    return () => rise.cancel();
  }, [delay]);
  return word;
}
