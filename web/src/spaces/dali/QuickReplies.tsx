import { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import { quickRepliesOnce, type QuickReply } from '@lilachat/shared';
import { insertIntoComposer } from '../../chat/composerInsert';
import { fetchKnowledge } from './prospectsApi';

/**
 * The quick replies over a prospect's composer (IA link 346, prototype out_o9/v6): a ⚡ chip per FAQ Dali knows; a tap
 * writes the answer into the field and never sends. What Dali knows is asked once per space while the page lives (it
 * costs agentes a round trip); a failure leaves no chips and is asked again next time.
 */

export function QuickReplies(props: { jwt: string; spaceId: string }) {
  const { jwt, spaceId } = props;
  const [replies, setReplies] = useState<QuickReply[]>([]);
  useEffect(() => {
    let alive = true;
    void quickRepliesOnce(spaceId, () => fetchKnowledge(jwt, spaceId)).then((found) => alive && setReplies(found));
    return () => {
      alive = false;
    };
  }, [jwt, spaceId]);
  if (replies.length === 0) return null;
  return (
    <div data-testid="respuestas-rapidas" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:none]">
      {replies.map((reply) => (
        <button
          key={reply.id}
          type="button"
          data-testid={`respuesta-${reply.id}`}
          title={reply.text}
          onClick={() => insertIntoComposer(reply.text)}
          className="inline-flex h-[34px] shrink-0 items-center gap-1 rounded-full border border-outline/20 bg-surface px-3 text-[13px] font-bold shadow-sm hover:bg-background dark:bg-surface-variant"
        >
          <Zap size={15} className="fill-current text-primary" />
          {reply.label}
        </button>
      ))}
    </div>
  );
}
