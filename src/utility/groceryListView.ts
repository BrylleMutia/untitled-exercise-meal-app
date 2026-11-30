import type { GroceryCategory, GroceryItem } from "@/types/domain";
import { groceryCategories, isGroceryCategory, normalizeGroceryName } from "./groceryCategory";
import { groceryItemOrigin } from "./groceryItemOrigin";

export const groceryStatuses = { all: "All statuses", unchecked: "Unchecked", checked: "Checked" } as const;
export const grocerySources = { all: "All sources", generated: "Generated", manual: "Manually added" } as const;
export const grocerySorts = { list: "List order", ascending: "A–Z", descending: "Z–A", unchecked: "Unchecked first" } as const;

export type GroceryView = {
  query: string;
  categories: GroceryCategory[];
  status: keyof typeof groceryStatuses;
  source: keyof typeof grocerySources;
  sort: keyof typeof grocerySorts;
};

export const defaultGroceryView: GroceryView = { query: "", categories: [], status: "all", source: "all", sort: "list" };

function hasOption<T extends string>(options: Record<T, string>, value: unknown): value is T {
  return typeof value === "string" && Object.hasOwn(options, value);
}

export function parseGroceryView(stored: string | null): GroceryView {
  if (!stored) return defaultGroceryView;
  try {
    const value: Partial<Record<keyof GroceryView, unknown>> | null = JSON.parse(stored);
    return {
      query: typeof value?.query === "string" ? value.query : "",
      categories: Array.isArray(value?.categories) ? [...new Set(value.categories.filter(isGroceryCategory))] : [],
      status: hasOption(groceryStatuses, value?.status) ? value.status : "all",
      source: hasOption(grocerySources, value?.source) ? value.source : "all",
      sort: hasOption(grocerySorts, value?.sort) ? value.sort : "list",
    };
  } catch {
    return defaultGroceryView;
  }
}

export function hasGroceryFilters(view: GroceryView) {
  return Boolean(view.query.trim() || view.categories.length || view.status !== "all" || view.source !== "all");
}

const groceryNameOrder = new Intl.Collator("en", { sensitivity: "base", numeric: true });

export function groceryListView(items: readonly GroceryItem[], view: GroceryView) {
  const query = normalizeGroceryName(view.query);
  const available = items.filter(item => !item.removed);
  const matches = available.filter(item => {
    if (query && !normalizeGroceryName(item.name).includes(query)) return false;
    if (view.categories.length && !view.categories.includes(item.category)) return false;
    if (view.status !== "all" && item.checked !== (view.status === "checked")) return false;
    return view.source === "all" || (groceryItemOrigin(item) === "Generated") === (view.source === "generated");
  });
  const sections = groceryCategories.flatMap(category => {
    const rows = matches.filter(item => item.category === category);
    if (!rows.length) return [];
    if (view.sort === "unchecked") rows.sort((first, second) => Number(first.checked) - Number(second.checked));
    if (view.sort === "ascending" || view.sort === "descending") {
      const direction = view.sort === "ascending" ? 1 : -1;
      rows.sort((first, second) => direction * groceryNameOrder.compare(first.name.trim(), second.name.trim()));
    }
    return [{ category, items: rows }];
  });
  return { sections, visibleCount: matches.length, totalCount: available.length };
}
