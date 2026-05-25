export type NavItemType = "system" | "feature" | "category" | "page" | "custom";

export type NavItem = {
  id: string;
  type: NavItemType;
  key?: string;
  refId?: number;
  label?: string;
  href?: string;
  active: boolean;
  children: NavItem[];
};

export type ResolvedNavItem = {
  id: string;
  label: string;
  href: string;
  hot?: boolean;
  icon?: "gift";
  children?: ResolvedNavItem[];
};

export const FEATURE_LABELS: Record<string, string> = {
  flashdeal: "Flash Deals",
  brand: "Brands",
  booking: "Book appointment",
  redeem: "Redeem",
  blogpost: "Blog",
  emicalculator: "EMI Calculator",
  location: "Locations",
  contact: "Contact",
};

export const SYSTEM_LABELS: Record<string, string> = {
  all_categories: "All Categories",
};

export function navDisplayLabel(item: NavItem): string {
  const custom = item.label?.trim();
  if (custom) return custom;
  if (item.type === "feature" && item.key) return FEATURE_LABELS[item.key] || item.key;
  if (item.type === "system" && item.key) return SYSTEM_LABELS[item.key] || item.key;
  if (item.type === "category" && item.refId != null) return `Category #${item.refId}`;
  if (item.type === "page" && item.refId != null) return `Page #${item.refId}`;
  if (item.type === "custom") return item.href || "Custom link";
  return item.id;
}

export function navTypeBadge(item: NavItem): string {
  if (item.type === "feature") return "Feature";
  if (item.type === "system") return "System";
  if (item.type === "category") return "Category";
  if (item.type === "page") return "Page";
  return "Custom";
}

type FlatNavRow = {
  item: NavItem;
  parentId: string | null;
  depth: number;
};

export function flattenNavTree(items: NavItem[], parentId: string | null = null, depth = 0): FlatNavRow[] {
  const out: FlatNavRow[] = [];
  for (const item of items) {
    out.push({ item, parentId, depth });
    if (item.children?.length) {
      out.push(...flattenNavTree(item.children, item.id, depth + 1));
    }
  }
  return out;
}

export function cloneNavTree(items: NavItem[]): NavItem[] {
  return items.map(item => ({
    ...item,
    children: cloneNavTree(item.children || []),
  }));
}

function findParentList(items: NavItem[], parentId: string | null): NavItem[] | null {
  if (parentId === null) return items;
  for (const item of items) {
    if (item.id === parentId) return item.children;
    const nested = findParentList(item.children || [], parentId);
    if (nested) return nested;
  }
  return null;
}

function isDescendant(items: NavItem[], ancestorId: string, candidateId: string): boolean {
  const ancestor = findItem(items, ancestorId);
  if (!ancestor) return false;
  const flat = flattenNavTree(ancestor.children || []);
  return flat.some(row => row.item.id === candidateId);
}

export function findItem(items: NavItem[], id: string): NavItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    const nested = findItem(item.children || [], id);
    if (nested) return nested;
  }
  return null;
}

function removeFromTree(items: NavItem[], id: string): { tree: NavItem[]; removed: NavItem | null } {
  const out: NavItem[] = [];
  let removed: NavItem | null = null;
  for (const item of items) {
    if (item.id === id) {
      removed = item;
      continue;
    }
    const result = removeFromTree(item.children || [], id);
    if (result.removed) {
      removed = result.removed;
      out.push({ ...item, children: result.tree });
    } else {
      out.push(item);
    }
  }
  return { tree: out, removed };
}

export function removeNavItem(items: NavItem[], id: string): NavItem[] {
  return removeFromTree(items, id).tree;
}

export function updateNavItem(items: NavItem[], id: string, patch: Partial<NavItem>): NavItem[] {
  return items.map(item => {
    if (item.id === id) {
      return { ...item, ...patch, children: patch.children ?? item.children };
    }
    return { ...item, children: updateNavItem(item.children || [], id, patch) };
  });
}

export function moveNavItem(
  items: NavItem[],
  activeId: string,
  overId: string,
  mode: "reorder" | "nest",
): NavItem[] {
  if (activeId === overId) return items;
  if (mode === "nest" && isDescendant(items, activeId, overId)) return items;

  const { tree, removed } = removeFromTree(items, activeId);
  if (!removed) return items;

  if (mode === "nest") {
    return updateNavItem(tree, overId, {
      children: [...(findItem(tree, overId)?.children || []), { ...removed, children: removed.children || [] }],
    });
  }

  const flat = flattenNavTree(tree);
  const overRow = flat.find(row => row.item.id === overId);
  if (!overRow) return items;

  const parentList = findParentList(tree, overRow.parentId);
  if (!parentList) return items;

  const overIndex = parentList.findIndex(i => i.id === overId);
  if (overIndex < 0) return items;

  const next = cloneNavTree(tree);
  const targetList = findParentList(next, overRow.parentId);
  if (!targetList) return items;
  targetList.splice(overIndex, 0, { ...removed, children: removed.children || [] });
  return next;
}

export function createCustomNavItem(label: string, href: string): NavItem {
  const slug = href.replace(/[^a-z0-9]+/gi, "-").slice(0, 40) || "link";
  const id = `custom:${slug}-${Date.now()}`;
  return {
    id,
    type: "custom",
    label: label.trim() || href.trim(),
    href: href.trim(),
    active: true,
    children: [],
  };
}
