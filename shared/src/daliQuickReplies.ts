import type { DaliKnowledge } from './daliKnowledge.js';

/**
 * The quick replies over a prospect's composer (IA link 346, José 15/12; prototype out_o9/v6): a chip per answer Dali
 * already knows (its FAQs); a tap writes the answer into the field, where the cursor is (the birthday's «Saludar» way),
 * and never sends. PURE.
 */

export type QuickReply = { id: string; label: string; text: string };

/** Chips past this many scroll off the side and nobody reaches them. */
const MAX_QUICK_REPLIES = 6;
/** A chip is one short line: a longer question is cut with «…». */
const MAX_LABEL = 26;

const shorten = (text: string): string => {
  const plain = text.trim().replace(/^¿/, '').replace(/\?$/, '');
  return plain.length > MAX_LABEL ? `${plain.slice(0, MAX_LABEL - 1).trimEnd()}…` : plain;
};

export function quickRepliesOf(knowledge: Pick<DaliKnowledge, 'faqs'> | null): QuickReply[] {
  if (!knowledge) return [];
  return knowledge.faqs
    .filter((faq) => faq.answer.trim() && faq.question.trim())
    .slice(0, MAX_QUICK_REPLIES)
    .map((faq) => ({ id: faq.id, label: shorten(faq.question), text: faq.answer.trim() }));
}

type KnowledgeAnswer = { ok: true; data: { knowledge: Pick<DaliKnowledge, 'faqs'> } } | { ok: false };
const asked = new Map<string, Promise<QuickReply[]>>();

/**
 * The quick replies of a space, asked ONCE while the page or the app lives (what Dali knows costs agentes a round
 * trip); a failure is forgotten, so the next chat asks again. `ask` is each platform's `fetchKnowledge`.
 */
export function quickRepliesOnce(spaceId: string, ask: () => Promise<KnowledgeAnswer>): Promise<QuickReply[]> {
  const cached = asked.get(spaceId);
  if (cached) return cached;
  const reading = ask().then((answer) => {
    if (answer.ok) return quickRepliesOf(answer.data.knowledge);
    asked.delete(spaceId);
    return [];
  });
  asked.set(spaceId, reading);
  return reading;
}
