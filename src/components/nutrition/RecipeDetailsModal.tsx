"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useApp } from "@/contexts/AppContext";
import { Button } from "@/components/ui/Button";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Modal } from "@/components/ui/Modal";
import type { GroupRecipeDetails } from "@/types/cookingGroup";
import { RecipeOverview } from "./RecipeOverview";

export function RecipeDetailsModal({ recipeId, onClose, returnFocus }: {
  recipeId: string;
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const { actions } = useApp();
  const load = useRef(actions.loadCookingRecipe);
  useEffect(() => { load.current = actions.loadCookingRecipe; }, [actions.loadCookingRecipe]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; data?: GroupRecipeDetails } | null>(null);
  useEffect(() => {
    let active = true;
    void load.current(recipeId).then(data => {
      if (active) setResult({ attempt, data: data.meal.archivedAt ? undefined : data });
    }).catch(() => {
      if (active) setResult({ attempt });
    });
    return () => { active = false; };
  }, [attempt, recipeId]);

  if (result?.attempt === attempt && result.data) {
    return <RecipeOverview meal={result.data.meal} foods={result.data.foods} returnFocus={returnFocus} onClose={onClose} readOnlyNote="Current recipe details. Grocery shows the batches and servings saved with the generation." />;
  }
  const loading = result?.attempt !== attempt;
  return <Modal open title="Recipe overview" returnFocus={returnFocus} onClose={onClose} footer={<div className="flex flex-wrap justify-between gap-2">
    <Button variant="soft" onClick={onClose}>Close</Button>
    {!loading ? <Button onClick={() => setAttempt(count => count + 1)}>Retry recipe</Button> : null}
  </div>}>
    {loading ? <LoadingIndicator label="Loading recipe…" /> : <p role="alert" className="text-sm text-danger-900">Recipe unavailable. If you’re offline, reconnect and retry.</p>}
  </Modal>;
}
