import type { DaliKnowledge } from './daliKnowledge.js';

/**
 * The quick replies over a prospect's composer (IA link 346, José 15/12; prototype out_o9/v6): a chip per answer Dali
 * already knows (its FAQs), and a tap FILLS the draft — it never sends. PURE.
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

/** The draft after a chip: the answer alone, or after what was already written. */
export function fillDraft(draft: string, text: string): string {
  const before = draft.trimEnd();
  return before ? `${before} ${text}` : text;
}
