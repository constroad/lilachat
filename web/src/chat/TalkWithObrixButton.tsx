import { AudioLines } from 'lucide-react';
import { TALK_ROW_NAME } from '@lilachat/shared';

/**
 * «Hablar con Obrix» in the person's own chat (José 18/12): a pill over the bar, the look of «Registrar con Obrix»
 * (`bg-badge`, the brand's accent). It opens the same talk the ⚡ row opened.
 */
export function TalkWithObrixButton({ onPress }: { onPress: () => void }) {
  return (
    <div className="mb-2 flex justify-center">
      <button type="button" data-testid="hablar-con-obrix" aria-label={TALK_ROW_NAME} onClick={onPress} className="flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-full bg-badge px-5 text-[15px] font-extrabold text-on-badge shadow-md shadow-badge/30 transition-transform active:scale-[0.975] motion-reduce:transition-none">
        <AudioLines size={20} />
        {TALK_ROW_NAME}
      </button>
    </div>
  );
}
