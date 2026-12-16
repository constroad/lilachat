import { anilloDeSubidaWeb } from './progresoDeSubida';

/** The ring and its disc (px). */
const DIAMETRO = 44;
const GROSOR = 3;
const RADIO = (DIAMETRO - GROSOR) / 2;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

/**
 * Over the picture while it uploads (audit 19/10), like WhatsApp Web: the ring
 * says how much is left and spins while there is no measure or the server is
 * processing. White over the photo in both themes. 15/12 (CHAT-MOTION d): the
 * arc glides between reports; the picture under it is half there (`PictureInBubble`).
 */
export function AnilloDeSubida({ razon }: { razon?: number }) {
  const { fraccion, girando } = anilloDeSubidaWeb(razon);
  return (
    <span data-testid="anillo-de-subida" role="progressbar" aria-label="Enviando" aria-valuenow={girando ? undefined : Math.round(fraccion * 100)} className="absolute inset-0 grid place-items-center">
      <span className="grid place-items-center rounded-full bg-black/45" style={{ width: DIAMETRO, height: DIAMETRO }}>
        <svg width={DIAMETRO} height={DIAMETRO} className={girando ? 'animate-spin' : '-rotate-90'}>
          <circle cx={DIAMETRO / 2} cy={DIAMETRO / 2} r={RADIO} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={GROSOR} />
          <circle
            cx={DIAMETRO / 2}
            cy={DIAMETRO / 2}
            r={RADIO}
            fill="none"
            stroke="white"
            strokeWidth={GROSOR}
            strokeLinecap="round"
            className="motion-ring-arc"
            strokeDasharray={CIRCUNFERENCIA}
            strokeDashoffset={CIRCUNFERENCIA * (1 - (girando ? 0.25 : fraccion))}
          />
        </svg>
      </span>
    </span>
  );
}
