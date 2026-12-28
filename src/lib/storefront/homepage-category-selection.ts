export type HomepageCategoryOption = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  sortOrder?: number;
  isActive?: boolean;
};

/**
 * Uses explicitly selected category IDs in their saved order.
 * A null/undefined setting is a legacy record, so default to useful leaf
 * subcategories first and then any main categories, capped at five.
 */
export function resolveHomepageCategorySelection(
  categories: HomepageCategoryOption[],
  selectedIds: string[] | null | undefined,
  limit = 5
): HomepageCategoryOption[] {
  const active = categories
    .filter((category) => category.isActive !== false)
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
  const byId = new Map(active.map((category) => [category.id, category]));
  const defaultOrder = [
    ...active.filter((category) => Boolean(category.parentId)),
    ...active.filter((category) => !category.parentId)
  ].map((category) => category.id);
  const requested = selectedIds == null ? defaultOrder : selectedIds;
  const unique = [...new Set(requested)].slice(0, Math.max(0, Math.min(5, limit)));
  return unique.map((id) => byId.get(id)).filter((item): item is HomepageCategoryOption => Boolean(item));
}

export function homepageCategoryGridClass(count: number): string {
  const safeCount = Math.max(1, Math.min(5, Math.floor(count)));
  return "category-grid category-grid--count-" + safeCount;
}
