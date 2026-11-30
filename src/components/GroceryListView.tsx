"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { IconButton } from "@/components/ui/IconButton";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/EmptyState";
import { groceryCategories } from "@/utility/groceryCategory";
import { defaultGroceryView, groceryListView, grocerySorts, grocerySources, groceryStatuses, hasGroceryFilters, parseGroceryView, type GroceryView } from "@/utility/groceryListView";
import { groceryViewKey, readGroceryView, saveGroceryView, subscribeToGroceryViews } from "@/services/groceryViewStorage";
import type { GroceryItem } from "@/types/domain";

const serverGroceryView = () => null;

export function GroceryListView({ items, userId, weekOf, groupId, disabled, renderHeader, renderItem, empty }: {
  items: readonly GroceryItem[];
  userId: string;
  weekOf: string;
  groupId?: string;
  disabled: boolean;
  renderHeader: (filter: ReactNode) => ReactNode;
  renderItem: (item: GroceryItem) => ReactNode;
  empty: ReactNode;
}) {
  const key = groceryViewKey(userId, weekOf, groupId);
  const savedView = useSyncExternalStore(subscribeToGroceryViews, () => readGroceryView(key), serverGroceryView);
  const view = useMemo(() => parseGroceryView(savedView), [savedView]);
  const { sections, visibleCount, totalCount } = useMemo(() => groceryListView(items, view), [items, view]);
  const filtersActive = hasGroceryFilters(view);
  const active = filtersActive || view.sort !== "list";
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const focusedItem = useRef<string | null>(null);
  const previousItems = useRef<string[]>([]);

  useEffect(() => {
    if (disabled) return;
    const visibleIds = sections.flatMap(section => section.items.map(item => item.id));
    const previousIds = previousItems.current;
    previousItems.current = visibleIds;
    const focusedId = focusedItem.current;
    if (!focusedId || visibleIds.includes(focusedId)) return;
    focusedItem.current = null;
    if (document.activeElement !== document.body) return;

    // A confirmed change can unmount the active row under a status or category filter.
    const index = previousIds.indexOf(focusedId);
    const candidates = [...previousIds.slice(index + 1), ...previousIds.slice(0, Math.max(0, index)).reverse(), ...visibleIds];
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>("[data-grocery-item]") ?? []);
    const next = candidates.map(id => rows.find(row => row.dataset.groceryItem === id)?.querySelector<HTMLElement>('input[type="checkbox"]:not(:disabled)')).find(Boolean);
    (next ?? trigger.current)?.focus();
  }, [disabled, sections]);

  return <>
    {renderHeader(<IconButton buttonRef={trigger} size="compact" label="Filter and sort" tooltip="Filter and sort"
      variant={active ? "primary" : "soft"} disabled={disabled} aria-haspopup="dialog" aria-expanded={open}
      aria-description={active ? "Custom grocery view active" : undefined}
      onClick={() => { focusedItem.current = null; setOpen(true); }}>
      <SlidersHorizontal className="h-5 w-5" aria-hidden />
    </IconButton>)}
    {open ? <GroceryFilterDialog applied={view} returnFocus={trigger} onClose={() => setOpen(false)} onApply={next => {
      saveGroceryView(key, next);
      setOpen(false);
    }} /> : null}
    <div ref={list} className="grid min-w-0 gap-3" onFocusCapture={event => {
      focusedItem.current = (event.target as HTMLElement).closest<HTMLElement>("[data-grocery-item]")?.dataset.groceryItem ?? null;
    }} onBlurCapture={event => {
      if (event.relatedTarget && event.relatedTarget !== document.body && !event.currentTarget.contains(event.relatedTarget)) focusedItem.current = null;
    }}>
      <p role="status" className={filtersActive && totalCount > 0 ? "px-1 text-sm font-semibold text-ink-soft" : "sr-only"}>
        {filtersActive && totalCount > 0 ? `${visibleCount} of ${totalCount} items` : null}
      </p>
      {totalCount === 0 ? empty : visibleCount === 0 ? <EmptyState title="No items match your filters" message="Adjust your search or reset the grocery view for this week."
        action={<Button variant="soft" disabled={disabled} onClick={() => { saveGroceryView(key, defaultGroceryView); trigger.current?.focus(); }}>Reset filters and sort</Button>} /> : null}
      {sections.map(({ category, items: rows }) => <Card key={category} padding="compact">
        <h3 className="font-extrabold">{category}</h3>
        <ul className="mt-2 grid gap-1">{rows.map(renderItem)}</ul>
      </Card>)}
    </div>
  </>;
}

function GroceryFilterDialog({ applied, returnFocus, onApply, onClose }: {
  applied: GroceryView;
  returnFocus: RefObject<HTMLButtonElement | null>;
  onApply: (view: GroceryView) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(applied);
  const search = useRef<HTMLInputElement>(null);

  return <Modal open title="Filter and sort" initialFocus={search} returnFocus={returnFocus} onClose={onClose}
    footer={<div className="flex flex-wrap gap-2 pb-2">
      <Button onClick={() => onApply({ ...draft, query: draft.query.trim() })}>Apply</Button>
      <Button variant="soft" onClick={() => setDraft(defaultGroceryView)}>Reset</Button>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
    </div>}>
    <div className="grid min-w-0 gap-5">
      <label className="grid min-w-0 gap-2 text-sm font-bold">Item name
        <input ref={search} type="search" className="input" value={draft.query} onChange={event => setDraft({ ...draft, query: event.target.value })} />
      </label>
      <GroceryViewSelect label="Shopping status" options={groceryStatuses} value={draft.status} onChange={status => setDraft({ ...draft, status })} />
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-bold">Categories</legend>
        <div className="flex flex-wrap gap-2">{groceryCategories.map(category => {
          const selected = draft.categories.includes(category);
          return <Button key={category} variant={selected ? "primary" : "soft"} aria-pressed={selected}
            className={`!min-h-11 max-w-full !rounded-full !px-4 !py-2 [overflow-wrap:anywhere] ${selected ? "" : "!bg-lav-50 hover:!bg-lav-100"}`}
            onClick={() => setDraft({ ...draft, categories: selected ? draft.categories.filter(value => value !== category) : [...draft.categories, category] })}>{category}</Button>;
        })}</div>
      </fieldset>
      <GroceryViewSelect label="Item source" options={grocerySources} value={draft.source} onChange={source => setDraft({ ...draft, source })} />
      <GroceryViewSelect label="Sort by" options={grocerySorts} value={draft.sort} onChange={sort => setDraft({ ...draft, sort })} />
    </div>
  </Modal>;
}

function GroceryViewSelect<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return <label className="grid min-w-0 gap-2 text-sm font-bold">{label}
    <select className="input min-w-0" value={value} onChange={event => onChange(event.target.value as T)}>
      {Object.keys(options).map(key => <option key={key} value={key}>{options[key as T]}</option>)}
    </select>
  </label>;
}
