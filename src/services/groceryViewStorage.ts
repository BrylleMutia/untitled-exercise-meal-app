import { hasGroceryFilters, type GroceryView } from "@/utility/groceryListView";

const changeEvent = "calicoach:grocery-view-change";
const temporaryViews = new Map<string, string | null>();

function userPrefix(userId: string) {
  return `calicoach:grocery-view:v1:${encodeURIComponent(userId)}:`;
}

export function groceryViewKey(userId: string, weekOf: string, groupId?: string) {
  return `${userPrefix(userId)}${groupId ? `group:${encodeURIComponent(groupId)}` : "personal"}:${weekOf}`;
}

export function readGroceryView(key: string) {
  if (temporaryViews.has(key)) return temporaryViews.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function saveGroceryView(key: string, view: GroceryView) {
  const stored = hasGroceryFilters(view) || view.sort !== "list" ? JSON.stringify(view) : null;
  try {
    if (stored === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, stored);
    temporaryViews.delete(key);
  } catch {
    temporaryViews.set(key, stored);
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function subscribeToGroceryViews(listener: () => void) {
  window.addEventListener(changeEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

export function clearUserGroceryViews(userId: string) {
  const prefix = userPrefix(userId);
  for (const key of temporaryViews.keys()) if (key.startsWith(prefix)) temporaryViews.delete(key);
  try {
    for (const key of Object.keys(window.localStorage)) if (key.startsWith(prefix)) window.localStorage.removeItem(key);
  } catch { /* Browser storage may be unavailable. */ }
  window.dispatchEvent(new Event(changeEvent));
}
