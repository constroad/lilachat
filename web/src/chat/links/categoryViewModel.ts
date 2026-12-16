import type { CategoryFilter, CategorySection, CategoryView, LinkChip } from '@lilachat/shared';

/** What the web's «Enlaces» adds to `shared/linkPage.ts`: the order, and the filter that still exists. */
export type LinkOrder = 'newest' | 'oldest';

/** `buildCategoryView` sorts newest first; «Más viejos» turns each group around. */
export function orderView(view: CategoryView, order: LinkOrder): CategoryView {
  if (order === 'newest') return view;
  return { ...view, sections: view.sections.map((section): CategorySection => ({ ...section, items: [...section.items].reverse() })) };
}

/** A category merged or deleted elsewhere falls back to «Todos». */
export const validFilter = (only: CategoryFilter, chips: readonly LinkChip[]): CategoryFilter => (chips.some((chip) => chip.id === only) ? only : 'all');
