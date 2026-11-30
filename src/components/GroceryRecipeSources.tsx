"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/contexts/AppContext";
import type { GroceryRecipeSource } from "@/types/backend";

export function GroceryRecipeSources({ weekOf, itemId, shared }: { weekOf: string; itemId: string; shared: boolean }) {
  const { actions } = useApp();
  const loader = useRef(actions.loadGroceryRecipeSources);
  useEffect(() => { loader.current = actions.loadGroceryRecipeSources; }, [actions.loadGroceryRecipeSources]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; recipes?: GroceryRecipeSource[] } | null>(null);

  useEffect(() => {
    let active = true;
    void loader.current(weekOf, itemId, shared).then(recipes => {
      if (active) setResult({ attempt, recipes });
    }).catch(() => {
      if (active) setResult({ attempt });
    });
    return () => { active = false; };
  }, [attempt, itemId, shared, weekOf]);

  const current = result?.attempt === attempt ? result : null;
  return <div className="mt-2 grid min-w-0 gap-1 text-xs text-ink-soft">
    <p className="font-bold text-ink">Recipes using this item</p>
    {!current ? <p role="status">Loading recipe sources…</p>
      : !current.recipes ? <div className="flex flex-wrap items-center gap-x-3">
        <p role="alert">Recipe sources could not be loaded.</p>
        <button type="button" className="min-h-11 font-bold underline underline-offset-2" onClick={() => setAttempt(count => count + 1)}>Retry recipe sources</button>
      </div>
      : current.recipes.length ? <ul className="grid list-disc gap-1 pl-4" aria-label="Recipes using this item">
        {current.recipes.map(recipe => <li key={recipe.id} className="break-words [overflow-wrap:anywhere]">{recipe.name}</li>)}
      </ul> : <p>No source recipe available.</p>}
  </div>;
}
