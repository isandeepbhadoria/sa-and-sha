/**
 * Groups a garment's separate variant listings (each still its own
 * Firestore product/URL/SKU — see AdminPage's Variants section) into one
 * shop-grid card and one product-detail-page swatch selector, so a style
 * with several Color/Print combinations doesn't clutter the grid with
 * near-duplicate cards.
 *
 * Grouping key is Pattern/Style Number alone — every Fabric Color + Print
 * Name combination under the same style lands on one page; the customer
 * only ever picks a print/swatch there, never a separate color (see
 * ProductDetailPage's swatch labels, which show Print Name only).
 *
 * A product with no Style Number set (legacy data, predates this
 * feature) never groups with anything else — it's always its own
 * singleton group, exactly like before.
 */

export interface GroupableProduct {
  id: string;
  styleNumber?: string;
  // Admin-controlled print order within the same style number — see
  // Product['variantSortOrder'] in types.ts. Undefined sorts after any
  // sibling that has an explicit order, otherwise original order is kept
  // (stable sort) so legacy/unordered styles are unaffected.
  variantSortOrder?: number;
}

export function productGroupKey(p: GroupableProduct): string | null {
  const styleNumber = (p.styleNumber || '').trim().toLowerCase();
  if (!styleNumber) return null;
  return styleNumber;
}

// Stable sort by variantSortOrder (ascending, undefined last) — the single
// place every consumer below goes through, so the admin's chosen print
// order shows up everywhere a style's prints are listed: which print's
// photo represents the style in the shop grid (siblings[0] after sorting)
// and the order of swatches in the product detail page's Print selector.
function sortByVariantOrder<T extends GroupableProduct>(items: T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const aOrder = a.item.variantSortOrder;
      const bOrder = b.item.variantSortOrder;
      if (aOrder === undefined && bOrder === undefined) return a.index - b.index;
      if (aOrder === undefined) return 1;
      if (bOrder === undefined) return -1;
      return aOrder - bOrder || a.index - b.index;
    })
    .map(({ item }) => item);
}

export interface ProductGroup<T> {
  representative: T;
  siblings: T[];
}

// Preserves the input order of each group's first-seen member for grouping
// (so this doesn't reshuffle an already-sorted/filtered product list by
// which group appears where), but each group's own siblings are ordered by
// variantSortOrder — so the representative is the admin's chosen 1st print,
// not just whichever sibling happened to appear first in the input.
export function groupProductsByStyle<T extends GroupableProduct>(
  productList: T[]
): ProductGroup<T>[] {
  const groups = new Map<string, T[]>();
  const order: string[] = [];
  for (const p of productList) {
    const key = productGroupKey(p) ?? `__ungrouped__${p.id}`;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key)!.push(p);
  }
  return order.map((key) => {
    const siblings = sortByVariantOrder(groups.get(key)!);
    return { representative: siblings[0], siblings };
  });
}

// The full sibling set for one specific product, in the admin's chosen
// print order — used on the product detail page to build the print swatch
// selector. Returns just the product itself when it has no Style Number
// (nothing to group with).
export function findPrintSiblings<T extends GroupableProduct>(
  product: T,
  allInGroup: T[]
): T[] {
  const key = productGroupKey(product);
  if (!key) return [product];
  return sortByVariantOrder(allInGroup.filter((p) => productGroupKey(p) === key));
}
