import { describe, expect, it } from "vitest";
import type { GroceryItem } from "@/types/domain";
import { defaultGroceryView, groceryListView, parseGroceryView } from "./groceryListView";

const item = (id: string, name: string, fields: Partial<GroceryItem> = {}): GroceryItem => ({
  id, name, category: "Produce", unit: "pcs", quantity: 1, generatedQuantity: 1, checked: false, ...fields,
});

describe("grocery list view", () => {
  it("combines normalized names, categories, status and manual provenance", () => {
    const rows = [
      item("manual", "Green   Apple", { custom: true }),
      item("transfer", "Green Apple", { custom: true, personalGenerated: true }),
      item("checked", "Green Apple", { custom: true, checked: true }),
      item("grain", "Green Apple", { custom: true, category: "Grains" }),
      item("removed", "Green Apple", { custom: true, removed: true }),
      item("name", "Banana", { custom: true }),
    ];
    const result = groceryListView(rows, { ...defaultGroceryView, query: " GREEN apple ", categories: ["Dairy", "Produce"], status: "unchecked", source: "manual" });
    expect(result).toEqual({ sections: [{ category: "Produce", items: [rows[0]] }], visibleCount: 1, totalCount: 5 });
    expect(groceryListView(rows, { ...defaultGroceryView, source: "generated" }).sections[0].items).toEqual([rows[1]]);
    expect(groceryListView(rows, { ...defaultGroceryView, query: "nothing" })).toMatchObject({ totalCount: 5, visibleCount: 0 });
    expect(groceryListView([], defaultGroceryView)).toMatchObject({ totalCount: 0, visibleCount: 0 });
  });

  it("sorts within unchanged category sections and preserves input order for tied rows", () => {
    const rows = [item("milk", "Milk", { category: "Dairy" }), item("z", "Zucchini", { checked: true }), item("a", "apple"), item("a2", "Apple", { checked: true }), item("b", "Banana")];
    const bySort = (sort: typeof defaultGroceryView.sort) => groceryListView(rows, { ...defaultGroceryView, sort }).sections.map(section => section.items.map(row => row.id));
    expect(bySort("list")).toEqual([["z", "a", "a2", "b"], ["milk"]]);
    expect(bySort("ascending")).toEqual([["a", "a2", "b", "z"], ["milk"]]);
    expect(bySort("descending")).toEqual([["z", "b", "a", "a2"], ["milk"]]);
    expect(bySort("unchecked")).toEqual([["a", "b", "z", "a2"], ["milk"]]);
    expect(rows.map(row => row.id)).toEqual(["milk", "z", "a", "a2", "b"]);
  });

  it("restores valid preferences and defaults invalid choices independently", () => {
    expect(parseGroceryView("{")).toEqual(defaultGroceryView);
    expect(parseGroceryView(JSON.stringify({ query: "oil", categories: ["Pantry", "invalid", "Pantry"], status: "checked", source: "invalid", sort: "invalid" })))
      .toEqual({ ...defaultGroceryView, query: "oil", categories: ["Pantry"], status: "checked" });
  });
});
