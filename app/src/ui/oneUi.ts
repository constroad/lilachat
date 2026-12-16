/**
 * The One UI pieces of the chats list (José 15/12, prototype `out_o9/v5`): a
 * section is a muted label over a rounded card of rows, on the background.
 * Literal class strings, so NativeWind sees them.
 */
/** Around a section: side margin and the gap to the next one. */
export const SECTION_CLASS = 'mx-3 mb-3';
/** A section's label row (prototype `.lbl`: 13, bold, muted, sentence case). */
export const SECTION_HEADER_CLASS = 'min-h-[40px] flex-row items-center px-2.5';
export const SECTION_LABEL_CLASS = 'text-[13px] font-bold text-on-surface-variant';
/** The card that holds the rows (prototype `.card`: radius 26, surface). */
export const CARD_CLASS = 'overflow-hidden rounded-[26px] bg-surface';
/** The line between two rows of a card (prototype `.card>.row+.row`): it starts where the text does, 72 from the edge. */
export const ROW_LINE_CLASS = 'ml-[72px] h-px bg-outline/15';
/** The same line beside a 62 cover (a saved link, prototype `.lr`): it starts 88 from the edge. */
export const COVER_ROW_LINE_CLASS = 'ml-[88px] mr-4 h-px bg-outline/15';
