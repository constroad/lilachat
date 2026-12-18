import { cssMotion, typingFaces } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { TypingOrbit } from './TypingOrbit';

export type Typist = { id: string; name: string; foto?: string };

/**
 * Who is writing, at the end of the conversation where their message will land (José 17/12, CHAT-MOTION e): their face
 * (up to three) and the dots, no words; the header keeps saying it. Its height opens in 160 ms; it goes in one frame,
 * when their message takes its place. The APK twin is `app/src/chat/typing/TypingRow.tsx`.
 */
export function TypingRow({ who, onOpened }: { who: readonly Typist[]; /** Its height finished opening: the list at the end follows it. */ onOpened?: () => void }) {
  const ids = typingFaces(who.map((one) => one.id));
  const faces = ids.map((id) => who.find((one) => one.id === id)!);
  return (
    <div data-testid="escribiendo" role="status" aria-label={`${faces.map((one) => one.name).join(', ')} ${faces.length > 1 ? 'están' : 'está'} escribiendo`} className="overflow-hidden" onAnimationEnd={(event) => event.target === event.currentTarget && onOpened?.()} style={{ animation: `motion-typing-open ${cssMotion('typingFade')} both` }}>
      <div className="flex h-9 items-center gap-2 pt-1.5">
        <span className="flex">
          {faces.map((one, index) => (
            <span key={one.id} className={`rounded-full border-2 border-background ${index ? '-ml-2' : ''}`}>
              <Avatar name={one.name} foto={one.foto} size={24} />
            </span>
          ))}
        </span>
        <span className="grid h-7 place-items-center rounded-full bg-burbuja-ajena px-2.5">
          <TypingOrbit />
        </span>
      </div>
    </div>
  );
}
