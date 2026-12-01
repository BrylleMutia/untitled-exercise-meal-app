import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultGroceryView, parseGroceryView } from "@/utility/groceryListView";
import { clearUserGroceryViews, groceryViewKey, readGroceryView, saveGroceryView } from "./groceryViewStorage";

function installStorage(blocked = false) {
  const data: Record<string, string> = {};
  Object.defineProperties(data, {
    getItem: { value: (key: string) => data[key] ?? null },
    setItem: { value: (key: string, value: string) => { data[key] = value; } },
    removeItem: { value: (key: string) => { delete data[key]; } },
  });
  const browser = new EventTarget();
  Object.defineProperty(browser, "localStorage", { get() { if (blocked) throw new Error("Storage blocked"); return data; } });
  vi.stubGlobal("window", browser);
}

afterEach(() => vi.unstubAllGlobals());

describe("grocery view storage", () => {
  it("isolates weeks, accounts, and shared list scopes during save, reset and account cleanup", () => {
    installStorage();
    const keys = [groceryViewKey("a", "2026-11-22"), groceryViewKey("a", "2026-11-29"), groceryViewKey("a", "2026-11-22", "group-a"), groceryViewKey("b", "2026-11-22", "group-a")];
    keys.forEach((key, index) => saveGroceryView(key, { ...defaultGroceryView, query: `item ${index}`, sort: "ascending" }));
    expect(keys.map(key => parseGroceryView(readGroceryView(key)).query)).toEqual(["item 0", "item 1", "item 2", "item 3"]);
    saveGroceryView(keys[0], defaultGroceryView);
    expect(readGroceryView(keys[0])).toBeNull();
    expect(parseGroceryView(readGroceryView(keys[1])).sort).toBe("ascending");
    clearUserGroceryViews("a");
    expect(keys.slice(0, 3).map(readGroceryView)).toEqual([null, null, null]);
    expect(parseGroceryView(readGroceryView(keys[3])).query).toBe("item 3");
  });

  it("uses a temporary view when browser storage is blocked", () => {
    installStorage(true);
    const key = groceryViewKey("blocked", "2026-11-22");
    saveGroceryView(key, { ...defaultGroceryView, status: "unchecked" });
    expect(parseGroceryView(readGroceryView(key)).status).toBe("unchecked");
    clearUserGroceryViews("blocked");
    expect(readGroceryView(key)).toBeNull();
  });
});
