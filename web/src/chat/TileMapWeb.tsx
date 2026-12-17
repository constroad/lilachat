import type { CSSProperties } from 'react';
import { DARK_MAP, MAP_PIN, mapTilesFor, type SharedLocation } from '@lilachat/shared';

const DARK_TILES = {
  '--dark-map': `invert(${DARK_MAP.invert}) hue-rotate(${DARK_MAP.hueRotateDeg}deg) brightness(${DARK_MAP.brightness}) contrast(${DARK_MAP.contrast}) saturate(${DARK_MAP.saturate})`,
} as CSSProperties;

/** The OpenStreetMap tiles around a point with the prototype's red pin on it, dark in dark mode (pending 11/12): the card and the big map. */
export function TileMapWeb(props: { location: SharedLocation; width: number; height: number; zoom?: number }) {
  const map = mapTilesFor(props.location, { width: props.width, height: props.height }, props.zoom);
  const radius = Math.min(map.accuracyRadius, Math.max(props.width, props.height));
  return (
    <span className="relative block max-w-full overflow-hidden bg-background" style={{ width: props.width, height: props.height }}>
      {/* In a narrower frame both sides are cut alike: the point stays in the middle and the credit in sight. */}
      <span className="absolute inset-y-0 left-1/2 -translate-x-1/2" style={{ width: props.width }}>
        <span className="absolute inset-0 dark:[filter:var(--dark-map)]" style={DARK_TILES}>
          {map.tiles.map((tile) => (
            <img key={tile.url} src={tile.url} alt="" referrerPolicy="strict-origin-when-cross-origin" loading="lazy" draggable={false} className="absolute max-w-none" style={{ left: tile.left, top: tile.top, width: 256, height: 256 }} />
          ))}
        </span>
        {radius > 6 ? <span className="absolute rounded-full border border-primary/60 bg-primary/15" style={{ left: map.pin.left - radius, top: map.pin.top - radius, width: radius * 2, height: radius * 2 }} /> : null}
        <span data-testid="pin-ubicacion" className="absolute text-call-end" style={{ left: map.pin.left - MAP_PIN.width / 2, top: map.pin.top - MAP_PIN.height }}>
          <svg width={MAP_PIN.width} height={MAP_PIN.height} viewBox={MAP_PIN.viewBox} className="block" aria-hidden>
            <path d={MAP_PIN.path} fill="currentColor" />
            <circle {...MAP_PIN.dot} fill="white" />
          </svg>
        </span>
      </span>
      <span className="absolute bottom-0 right-0 bg-surface/80 pl-1 pr-2 text-[9px] leading-[13px] text-on-surface-variant">© OpenStreetMap</span>
    </span>
  );
}
