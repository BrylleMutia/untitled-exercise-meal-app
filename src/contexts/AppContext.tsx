"use client";
import { groceryCategoryMessage, type GroceryCategoryChoice, type GroceryCategoryPreference, type GroceryExtraSubmission } from "@/utility/groceryCategory";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { GroceryRecipeSource, IngredientConversionCandidate } from "@/types/backend";
import { createClient } from "@/lib/supabase/client";
import { createSupabaseRepository } from "@/services/supabaseRepository";
import { reviewedMealValidationError } from "@/utility/reviewedMealValidation";
import type {
  DraftEnvelope,
  AccountExport,
  MutationOutcome,
  RepositoryError,
  WorkoutPlanOverrideInput,
  ProgressionDecisionInput,
  RemoveWorkoutOverrideInput,
  HistoryQuery,
  HistoryReadModel,
  SaveReviewedMealInput,
  SaveRecipeInput,
  GenerateNutritionWeekInput,
  RecipeCardReadModel,
  NutritionWeekReadModel,
  SetRecipeFavoriteInput,
  SetGroceryTotalAmountInput,
  ManualPlanningReview,
} from "@/types/backend";
import type {
  AppSnapshot,
  Meal,
  MealPlan,
  PlannedMeal,
  NutritionLog,
  Food,
  SemanticEvent,
  Toast,
  UnitSystem,
  Weekday,
  UserProfile,
  WorkoutSession,
  LoggedMeal,
  TrainingProgram,
  CustomWorkoutDefinition,
  CustomWorkoutSession,
} from "@/types/domain";
import type { SnapshotRepository } from "@/services/repository";
import { clearDraft, clearUserDrafts, listDrafts, readDraft } from "@/services/draftStore";
import { suggestProgression, type ProgressionSuggestion } from "@/utility/progression";
import { todayKey } from "@/utility/dates";
import { nutritionWeekSnapshot } from "@/utility/nutritionWeek";
import { validGroceryCentavos } from "@/utility/groceryAmount";
import { cookingGroupRepository } from "@/services/cookingGroupRepository";
import type { GroupCommand, GroupCommandResult, GroupPlanningInput, GroupPreview, GroupRecipeDetails, GroupWeek } from "@/types/cookingGroup";

export interface AppActions {
  loadCookingRecipe(id: string): Promise<GroupRecipeDetails>;
  loadCookingGroupWeek(weekOf: string): Promise<GroupWeek>;
  cookingGroupCommand(input: GroupCommand): Promise<GroupCommandResult>;
  previewCookingGroup(input: GroupPlanningInput): Promise<GroupPreview>;
  loadNutritionWeek(weekOf: string): Promise<NutritionWeekReadModel>;
  loadRecipeCardMetadata(asOfDate: string): Promise<RecipeCardReadModel>;
  loadGroceryNameSuggestions(query: string, groupId?: string): Promise<import("@/types/grocerySuggestions").GroceryNameHistoryCandidate[]>;
  loadGroceryCategoryPreferences(groupId?: string): Promise<GroceryCategoryPreference[]>;
  loadGroceryRecipeSources(weekOf: string, itemId: string, shared: boolean): Promise<GroceryRecipeSource[]>;
  loadIngredientConversions(foodIds: string[]): Promise<IngredientConversionCandidate[]>;
  setRecipeFavorite(input: SetRecipeFavoriteInput): Promise<RecipeCardReadModel>;
  saveCustomWorkout(id: string, expectedVersion: number, definition: CustomWorkoutDefinition): Promise<boolean>;
  startCustomWorkout(workoutId: string, expectedVersion: number): Promise<boolean>;
  saveCustomSession(session: CustomWorkoutSession): Promise<boolean>;
  selectTrainingProgram(program: TrainingProgram): Promise<boolean>;
  saveDailySteps(date: string, steps: number, walkingMinutes?: number, expectedRevision?: number): Promise<boolean>;
  setWeekStart(weekStartsOn: Weekday, expectedRevision: number): Promise<boolean>;
  setDailyStepTarget(target: number | null, expectedRevision: number): Promise<boolean>;
  deleteDailySteps(date: string, expectedRevision: number): Promise<boolean>;
  setCelebrations(enabled: boolean): Promise<boolean>;
  notify(message: string, tone?: Toast["tone"]): void;
  clearError(): void;
  refreshSnapshot(options?: { silent?: boolean }): Promise<boolean>;
  loadHistory(query?: HistoryQuery): Promise<HistoryReadModel | null>;
  getProgressionRecommendations(): Array<{
    slotKey: string;
    plannedExerciseId: string;
    suggestion: ProgressionSuggestion;
  }>;
  restoreDraft<T>(draftType: string): Promise<DraftEnvelope<T> | null>;
  inspectDrafts(): Promise<DraftEnvelope<unknown>[]>;
  discardDraft(draftType: string): Promise<void>;
  completeOnboarding(profile: UserProfile, goal?: OnboardingGoal): Promise<boolean>;
  updateProfile(profile: UserProfile, goal?: OnboardingGoal): Promise<boolean>;
  updateUnits(units: UnitSystem): Promise<void>;
  updateNotificationPreference(enabled: boolean): Promise<void>;
  startSession(workoutId: string): Promise<string>;
  saveSession(session: WorkoutSession): Promise<void>;
  finishSession(sessionId: string): Promise<boolean>;
  abandonSession(sessionId: string): Promise<boolean>;
  logNutrition(input: Omit<NutritionLog, "id" | "createdAt">, fixedKey?: string, week?: NutritionWeekReadModel, singlePlannedPortion?: boolean): Promise<boolean>;
  updateNutrition(entry: NutritionLog): Promise<boolean>;
  saveFood(food: Omit<Food, "id"> & { id?: string }): Promise<boolean>;
  logSavedMeal(
    date: string,
    slot: NutritionLog["slot"],
    entries: Array<Omit<NutritionLog, "id" | "createdAt">>,
    meal?: Meal,
    fixedKey?: string,
    recipeServings?: number,
  ): Promise<boolean>;
  saveReviewedMeal(input: Omit<SaveReviewedMealInput, "idempotencyKey">, fixedKey?: string, week?: NutritionWeekReadModel): Promise<boolean>;
  updateLoggedMeal(loggedMeal: LoggedMeal, ingredients: Array<Omit<NutritionLog, "id" | "createdAt">>, portion?: { servings: number; previousServings?: number; retryKey: string }): Promise<boolean>;
  deleteLoggedMeal(loggedMealId: string, expectedRevision?: number, fixedKey?: string): Promise<boolean>;
  deleteNutrition(id: string, expectedRevision?: number, fixedKey?: string): Promise<boolean>;
  logWeight(weightKg: number, date: string): Promise<void>;
  toggleGrocery(id: string, week?: NutritionWeekReadModel): Promise<void>;
  setGroceryQuantity(id: string, quantity: number, week: NutritionWeekReadModel, options: { calendarRevision: number; groceryRevision: number; idempotencyKey: string; categoryChoice?: GroceryCategoryChoice }): Promise<boolean>;
  removeGroceryItem(id: string, week?: NutritionWeekReadModel): Promise<boolean>;
  addCustomGrocery(name: string, quantity: number, unit: string, week?: NutritionWeekReadModel, categoryChoice?: GroceryCategoryChoice, submission?: GroceryExtraSubmission): Promise<boolean>;
  regenerateGrocery(week?: NutritionWeekReadModel): Promise<void>;
  setGroceryTotalAmount(input: Omit<SetGroceryTotalAmountInput, "currentSnapshot">, week: NutritionWeekReadModel): Promise<boolean>;
  skipPlannedMeal(id: string, week?: NutritionWeekReadModel): Promise<void>;
  removePlannedMeal(id: string, week: NutritionWeekReadModel, fixedKey: string): Promise<boolean>;
  editMealPlan(mealPlan: MealPlan, week?: NutritionWeekReadModel): Promise<boolean>;
  generateNutritionWeek(input: Omit<GenerateNutritionWeekInput, "currentSnapshot">, week: NutritionWeekReadModel): Promise<boolean>;
  addPlannedMeal(plannedMeal: PlannedMeal, newFoods?: Food[], newMeal?: Meal, fixedKey?: string, week?: NutritionWeekReadModel, review?: ManualPlanningReview): Promise<boolean>;
  resetPlan(): Promise<void>;
  applyWorkoutOverride(input: Omit<WorkoutPlanOverrideInput, "currentSnapshot">): Promise<void>;
  removeWorkoutOverride(input: Omit<RemoveWorkoutOverrideInput, "currentSnapshot">): Promise<void>;
  applyProgressionDecision(input: Omit<ProgressionDecisionInput, "currentSnapshot">): Promise<boolean>;
  saveMeal(meal: Meal): Promise<boolean>;
  saveRecipe(input: Omit<SaveRecipeInput, "currentSnapshot">): Promise<boolean>;
  archiveMeal(mealId: string): Promise<boolean>;
  exportData(): Promise<AccountExport | null>;
  deleteAccount(): Promise<boolean>;
  retryLast(): Promise<boolean>;
}

type OnboardingGoal = {
  targetWeightKg?: number;
  desiredRateKgPerWeek?: number;
  targetDate?: string;
  weeklyWorkoutTarget?: number;
  skillTargets?: Record<string, number>;
};

interface AppContextValue {
  hydrated: boolean;
  pendingMutation: string | null;
  error: RepositoryError | null;
  snapshot: AppSnapshot;
  actions: AppActions;
  toasts: Toast[];
  events: SemanticEvent[];
}

const AppContext = createContext<AppContextValue | null>(null);

function createEmptySnapshot(userId = ""): AppSnapshot {
  return {
    schemaVersion: 1,
    userId,
    onboarded: false,
    profile: null,
    foods: [],
    goal: null,
    target: null,
    plan: null,
    workoutOverrides: [],
    mealPlan: null,
    sessions: [],
    nutritionLogs: [],
    loggedMeals: [],
    weights: [],
    grocery: null,
    savedMeals: [],
    progressionDecisions: [],
    dailySteps: [],
    nutritionWeekTargets: [],
    customWorkouts: [],
    customSessions: [],
  };
}

function errorFromUnknown(value: unknown): RepositoryError {
  if (value && typeof value === "object" && "repositoryError" in value) {
    const candidate = (value as { repositoryError?: RepositoryError }).repositoryError;
    if (candidate) return candidate;
  }
  return {
    code: "retryable",
    message: value instanceof Error ? value.message : "The request could not be completed.",
    retryable: true,
  };
}

function appendEvents(current: SemanticEvent[], outcome: MutationOutcome) {
  return [...current, ...outcome.events].slice(-20);
}

type MutationOperation = (
  current: AppSnapshot,
  idempotencyKey: string,
) => Promise<MutationOutcome>;

type RetryIntent =
  | {
      kind: "mutation";
      userId: string;
      label: string;
      operation: MutationOperation;
      mutationKey: string;
      /** Stale writes must be intentionally reapplied with a new key. */
      reuseKey: boolean;
    }
  | { kind: "export"; userId: string; mutationKey: string };

export function AppProvider({
  children,
  initialSnapshot = null,
}: {
  children: ReactNode;
  initialSnapshot?: AppSnapshot | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const isAuthRoute = pathname.startsWith("/auth");
  const supabase = useMemo(() => {
    try {
      return createClient();
    } catch {
      return null;
    }
  }, []);
  const repository = useMemo<SnapshotRepository | null>(() => {
    return supabase ? createSupabaseRepository(supabase, initialSnapshot?.profile?.calendarRevision) : null;
  }, [supabase, initialSnapshot?.profile?.calendarRevision]);
  const [snapshot, setSnapshot] = useState<AppSnapshot>(
    () => initialSnapshot ?? createEmptySnapshot(),
  );
  const [hydrated, setHydrated] = useState(
    () => Boolean(initialSnapshot) || !repository || isAuthRoute,
  );
  const [pendingMutation, setPendingMutation] = useState<string | null>(null);
  const [error, setError] = useState<RepositoryError | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [events, setEvents] = useState<SemanticEvent[]>([]);
  const toastSequence = useRef(0);
  const retryRef = useRef<RetryIntent | null>(null);
  const snapshotRef = useRef(snapshot);
  const pendingRef = useRef(false);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const notify = useCallback((message: string, tone: Toast["tone"] = "ok") => {
    // Keep IDs unique across a Fast Refresh/provider remount as well as
    // within one mounted queue. Duplicate keys can otherwise make an older
    // toast disappear or be announced inconsistently by assistive tech.
    const id = Math.max(toastSequence.current + 1, Date.now());
    toastSequence.current = id;
    setToasts((toasts) => [
      ...toasts,
      { id, message, tone },
    ]);
  }, []);

  useEffect(() => {
    if (isAuthRoute || !repository || initialSnapshot) {
      return;
    }

    let active = true;
    void repository
      .load()
      .then((loaded) => {
        if (!active) return;
        if (!loaded) {
          throw new Error("Your account session could not be loaded. Please retry.");
        }
        snapshotRef.current = loaded;
        setSnapshot(loaded);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        const nextError = errorFromUnknown(reason);
        setError(nextError);
        notify("Your saved data could not be loaded. Retry from this screen.", "error");
      })
      .finally(() => {
        if (active) setHydrated(true);
      });

    return () => {
      active = false;
    };
  }, [initialSnapshot, isAuthRoute, notify, repository]);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setTimeout(() => setToasts((current) => current.slice(1)), 3200);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  const execute = useCallback(
    async (
      label: string,
      operation: MutationOperation,
      fixedKey?: string,
    ): Promise<MutationOutcome | null> => {
      if (pendingRef.current) {
        notify("Please wait for the current save to finish.", "info");
        return null;
      }
      if (!repository) {
        const nextError: RepositoryError = {
          code: "not_authenticated",
          message: "Supabase is not configured for durable data.",
          retryable: false,
        };
        setError(nextError);
        notify(nextError.message, "error");
        return null;
      }

      setPendingMutation(label);
      pendingRef.current = true;
      setError(null);
      const mutationUserId = snapshotRef.current.userId;
      const mutationKey = fixedKey ?? (
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      );
      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          throw Object.assign(new Error("You are offline. Your draft is retained; reconnect and retry."), { repositoryError: { code: "retryable", message: "You are offline. Your draft is retained; reconnect and retry.", retryable: true } satisfies RepositoryError });
        }
        const outcome = await operation(snapshotRef.current, mutationKey);
        retryRef.current = null;
        snapshotRef.current = outcome.snapshot;
        setSnapshot(outcome.snapshot);
        setEvents((current) => appendEvents(current, outcome));
        return outcome;
      } catch (reason: unknown) {
        let nextError = errorFromUnknown(reason);
        if (nextError.code === "not_authenticated" && supabase) {
          let refreshFailed = false;
          let refreshedUserId: string | undefined;
          const expectedUserId = snapshotRef.current.userId || undefined;
          try {
            const refreshed = await supabase.auth.refreshSession();
            if (refreshed.error) {
              refreshFailed = true;
            }
            refreshedUserId = refreshed.data.session?.user.id;
          } catch {
            refreshFailed = true;
          }
          if (!refreshFailed && refreshedUserId && expectedUserId && refreshedUserId === expectedUserId) {
            try {
              const replayed = await operation(snapshotRef.current, mutationKey);
              retryRef.current = null;
              snapshotRef.current = replayed.snapshot;
              setSnapshot(replayed.snapshot);
              setEvents((current) => appendEvents(current, replayed));
              notify("Your session was refreshed and the save was retried.", "ok");
              return replayed;
            } catch (replayReason: unknown) {
              nextError = errorFromUnknown(replayReason);
              if (nextError.code === "not_authenticated") refreshFailed = true;
            }
          }
          if (refreshFailed || !refreshedUserId || !expectedUserId || refreshedUserId !== expectedUserId) {
            const returnPath = typeof window === "undefined"
              ? "/"
              : `${window.location.pathname}${window.location.search}`;
            if (typeof window !== "undefined") {
              router.replace(`/auth/sign-in?next=${encodeURIComponent(returnPath)}`);
              return null;
            }
          }
        }
        if (nextError.code === "stale_version") {
          let refreshedSnapshotAvailable = false;
          try {
            const refreshedSnapshot = await repository.load();
            if (refreshedSnapshot) {
              // Keep immediate reapplication on the same authoritative base
              // even before React commits the state update/effect cycle.
              snapshotRef.current = refreshedSnapshot;
              setSnapshot(refreshedSnapshot);
              refreshedSnapshotAvailable = true;
            }
            notify("Your saved data changed elsewhere. Review your draft and apply it again.", "warn");
          } catch {
            // The original draft remains in the form/draft repository for a later retry.
          }
          nextError = {
            ...nextError,
            details: nextError.details
              ? {
                  ...nextError.details,
                  refreshedSnapshotAvailable,
                }
              : label === "set_daily_step_target"
                ? { entity: "profile", refreshedSnapshotAvailable }
                : undefined,
          };
        }
        retryRef.current = {
          kind: "mutation",
          userId: mutationUserId,
          label,
          operation,
          mutationKey,
          reuseKey: nextError.code !== "stale_version",
        };
        setError(nextError);
        notify(nextError.message, "error");
        return null;
      } finally {
        pendingRef.current = false;
        setPendingMutation(null);
      }
    },
    [notify, repository, router, supabase],
  );

  const actions = useMemo<AppActions>(
    () => ({
      notify,
      async loadCookingRecipe(id) {
        if (!supabase) throw new Error("Sign in to read shared recipes.");
        return cookingGroupRepository(supabase).recipe(id);
      },
      async loadCookingGroupWeek(weekOf) {
        if (!supabase) throw new Error("Sign in to read your cooking group.");
        return cookingGroupRepository(supabase).load(weekOf);
      },
      async previewCookingGroup(input) {
        if (!supabase) throw new Error("Sign in to generate a group plan.");
        return cookingGroupRepository(supabase).preview(input);
      },
      async cookingGroupCommand(input) {
        if (!supabase || !repository) throw new Error("Sign in to change your cooking group.");
        if (pendingRef.current) throw new Error("Wait for the current save to finish.");
        pendingRef.current = true;
        setPendingMutation("cooking_group");
        try {
          const result = await cookingGroupRepository(supabase).command(input);
          if (input.action === "leave") {
            const drafts = await listDrafts(snapshotRef.current.userId);
            await Promise.all(drafts.filter(draft => draft.draftType.includes(input.groupId)).map(draft => clearDraft(snapshotRef.current.userId, draft.draftType)));
          }
          if (input.action !== "inspect-pin") {
            const refreshed = await repository.load();
            if (refreshed) setSnapshot(refreshed);
          }
          setError(null);
          if (input.action === "grocery" && result.groceryItem) {
            if (input.operation === "add") notify(groceryCategoryMessage(result.groceryItem, "added"));
            else if (result.previousCategory !== result.groceryItem.category) notify(groceryCategoryMessage(result.groceryItem, "moved"));
          }
          return result;
        } catch (reason) {
          const message = reason instanceof Error ? reason.message : "Shared changes could not be saved.";
          setError({ code: /changed|stale|latest|refresh.*review/i.test(message) ? "stale_version" : "retryable", message, retryable: true });
          throw reason;
        } finally { pendingRef.current = false; setPendingMutation(null); }
      },
      async loadNutritionWeek(weekOf) {
        if (!repository) throw new Error("Sign in to load weekly nutrition.");
        return repository.loadNutritionWeek(weekOf);
      },
      async loadGroceryNameSuggestions(query, groupId) {
        if (!repository) throw new Error("Sign in to read past grocery names.");
        return repository.loadGroceryNameSuggestions(query, groupId);
      },
      async loadGroceryCategoryPreferences(groupId) {
        if (!repository) throw new Error("Sign in to load saved categories.");
        return repository.loadGroceryCategoryPreferences(groupId);
      },
      async loadGroceryRecipeSources(weekOf, itemId, shared) {
        if (!repository) throw new Error("Sign in to read recipe sources.");
        return repository.loadGroceryRecipeSources(weekOf, itemId, shared);
      },
      async loadIngredientConversions(foodIds) {
        if (!repository) throw new Error("Sign in to load saved conversions.");
        return repository.loadIngredientConversions(foodIds);
      },
      async loadRecipeCardMetadata(asOfDate) {
        if (!repository) throw new Error("Sign in to load favorites.");
        return repository.loadRecipeCardMetadata(asOfDate);
      },
      async setRecipeFavorite(input) {
        if (!repository) throw new Error("Sign in to change favorites.");
        return repository.setRecipeFavorite(input);
      },
      clearError() {
        setError(null);
      },
      async refreshSnapshot(options) {
        if (!repository) return false;
        const expectedUserId = snapshotRef.current.userId;
        try {
          const refreshedSnapshot = await repository.load();
          if (!refreshedSnapshot || snapshotRef.current.userId !== expectedUserId || expectedUserId && refreshedSnapshot.userId !== expectedUserId) return false;
          snapshotRef.current = refreshedSnapshot;
          setSnapshot(refreshedSnapshot);
          setError(null);
          if (!options?.silent) notify("Current account data refreshed.", "ok");
          return true;
        } catch (reason: unknown) {
          if (snapshotRef.current.userId !== expectedUserId) return false;
          const nextError = errorFromUnknown(reason);
          setError(nextError);
          if (!options?.silent) notify("The latest account data could not be loaded yet.", "error");
          return false;
        }
      },
      async loadHistory(query) {
        if (!repository) return null;
        try {
          return await repository.loadHistory(query);
        } catch (reason: unknown) {
          const nextError = errorFromUnknown(reason);
          setError(nextError);
          notify("History could not be loaded yet. Showing the latest cached view.", "error");
          return null;
        }
      },
      getProgressionRecommendations() {
        const current = snapshotRef.current;
        if (!current.plan || current.plan.trainingProgram === "pilates") return [];
        return current.plan.workouts.flatMap((workout) => workout.exercises.flatMap((exercise, index) => {
          const suggestion = suggestProgression(exercise.exerciseId, current.sessions);
          if (!suggestion) return [];
          return [{
            slotKey: exercise.slotKey ?? `day:${workout.dayOfWeek}:exercise:${exercise.sortOrder ?? index + 1}`,
            plannedExerciseId: exercise.id,
            suggestion,
          }];
        }));
      },
      async restoreDraft<T>(draftType: string) {
        const userId = snapshotRef.current.userId;
        return userId ? readDraft<T>(userId, draftType) : null;
      },
      async inspectDrafts() {
        const userId = snapshotRef.current.userId;
        return userId ? listDrafts(userId) : [];
      },
      async discardDraft(draftType: string) {
        const userId = snapshotRef.current.userId;
        if (userId) await clearDraft(userId, draftType);
      },

      async completeOnboarding(profile, goal) {
        const outcome = await execute("complete_onboarding", (current, idempotencyKey) =>
          repository!.completeOnboarding({ profile, goal, currentSnapshot: current, idempotencyKey }),
        );
        return Boolean(outcome);
      },

      async saveDailySteps(date, steps, walkingMinutes, expectedRevision) {
        const outcome = await execute("save_daily_steps", (current, idempotencyKey) => repository!.saveDailySteps({
          date, steps, walkingMinutes,
          expectedRevision: expectedRevision ?? current.dailySteps.find((entry) => entry.date === date)?.revision ?? 0,
          idempotencyKey,
        }));
        return Boolean(outcome);
      },
      async deleteDailySteps(date, expectedRevision) {
        const outcome = await execute("delete_daily_steps", (_current, idempotencyKey) => repository!.deleteDailySteps({ date, expectedRevision, idempotencyKey }));
        return Boolean(outcome);
      },
      async setCelebrations(enabled) {
        const outcome = await execute("set_celebrations", (current, idempotencyKey) => repository!.setCelebrations({ enabled, expectedRevision: current.profile?.revision ?? 1, idempotencyKey }));
        return Boolean(outcome);
      },
      async setWeekStart(weekStartsOn, expectedRevision) {
        const outcome = await execute("set_week_start", (_current, idempotencyKey) => repository!.setWeekStart({ weekStartsOn, expectedRevision, idempotencyKey }));
        return Boolean(outcome);
      },
      async setDailyStepTarget(target, expectedRevision) {
        const outcome = await execute("set_daily_step_target", (_current, idempotencyKey) =>
          repository!.setDailyStepTarget({ target, expectedRevision, idempotencyKey }),
        );
        return Boolean(outcome);
      },
      async selectTrainingProgram(program) {
        const outcome = await execute("select_training_program", (current, idempotencyKey) => repository!.selectTrainingProgram({ program, currentSnapshot: current, idempotencyKey }));
        return Boolean(outcome);
      },
      async saveCustomWorkout(id, expectedVersion, definition) {
        const outcome = await execute("save_custom_workout", (current, idempotencyKey) => {
          if (!current.profile) throw new Error("not_authenticated");
          return repository!.saveCustomWorkout({ id, expectedVersion, definition, profile: current.profile, idempotencyKey });
        });
        return Boolean(outcome);
      },
      async startCustomWorkout(workoutId, expectedVersion) {
        const outcome = await execute("start_custom_workout", (_current, idempotencyKey) => repository!.startCustomWorkout({ id: `custom-session-${idempotencyKey}`, workoutId, expectedVersion, date: todayKey(), idempotencyKey }));
        return Boolean(outcome);
      },
      async saveCustomSession(session) {
        const outcome = await execute("save_custom_workout_session", (_current, idempotencyKey) => repository!.saveCustomSession({ id: session.id, expectedRevision: session.revision, actual: session.actual, status: session.status, idempotencyKey }));
        return Boolean(outcome);
      },

      async updateProfile(profile, goal) {
        const outcome = await execute("update_profile", (current, idempotencyKey) =>
          repository!.updateProfile({ profile, goal, currentSnapshot: current, idempotencyKey }),
        );
        return Boolean(outcome);
      },

      async updateUnits(units) {
        await execute("update_units", (current, idempotencyKey) =>
          repository!.updateUnits({ units, currentSnapshot: current, idempotencyKey }),
        );
      },

      async startSession(workoutId) {
        const outcome = await execute("start_workout_session", (current, idempotencyKey) =>
          repository!.startSession({ workoutId, currentSnapshot: current, idempotencyKey }),
        );
        return outcome?.resultRefs?.session_id ?? "";
      },

      async saveSession(session) {
        await execute("save_workout_session", (current, idempotencyKey) =>
          repository!.saveSession({ session, currentSnapshot: current, idempotencyKey }),
        );
      },

      async finishSession(sessionId) {
        const session = snapshotRef.current.sessions.find((candidate) => candidate.id === sessionId);
        if (!session) return false;
        const outcome = await execute("finish_workout_session", (current, idempotencyKey) =>
          repository!.finishSession({ session, currentSnapshot: current, idempotencyKey }),
        );
        return Boolean(outcome);
      },

      async abandonSession(sessionId) {
        const outcome = await execute("abandon_workout_session", (current, idempotencyKey) =>
          repository!.abandonSession({ sessionId, currentSnapshot: current, idempotencyKey }),
        );
        return Boolean(outcome);
      },

      async logNutrition(input, fixedKey, week, singlePlannedPortion) {
        const numericValues = [
          input.servings,
          ...(input.servingQuantity === undefined ? [] : [input.servingQuantity]),
          input.calories,
          input.proteinG,
          input.carbsG,
          input.fatG,
          ...(input.fiberG === undefined ? [] : [input.fiberG]),
        ];
        if (!Number.isFinite(input.servings) || input.servings <= 0 || (input.servingQuantity !== undefined && input.servingQuantity <= 0) || numericValues.slice(1).some((value) => !Number.isFinite(value) || value < 0)) {
          notify("Servings must be positive; nutrition values may be zero or higher.", "error");
          return false;
        }
        const outcome = await execute("save_nutrition_log", (current, idempotencyKey) => repository!.saveNutrition({
          entry: input,
          ...(singlePlannedPortion ? { singlePlannedPortion: true } : {}),
          ...(input.plannedMealId ? { expectedMealPlanVersion: week?.mealPlan?.version ?? current.mealPlan?.version } : {}),
          idempotencyKey,
        }), fixedKey);
        return Boolean(outcome);
      },

      async saveReviewedMeal(input, fixedKey, week) {
        const validationError = reviewedMealValidationError(input);
        if (validationError) {
          notify(validationError, "error");
          return false;
        }
        const outcome = await execute("save_reviewed_meal", (current, idempotencyKey) => repository!.saveReviewedMeal({
          ...input,
          ...(input.plannedMealId ? { expectedMealPlanVersion: week?.mealPlan?.version ?? current.mealPlan?.version } : {}),
          idempotencyKey,
        }), fixedKey);
        return Boolean(outcome);
      },

      async updateNotificationPreference(enabled) {
        await execute("update_notification_preference", (current, idempotencyKey) =>
          repository!.updateNotificationPreference({ enabled, currentSnapshot: current, idempotencyKey }),
        );
      },

      async updateNutrition(entry) {
        const numericValues = [
          entry.servings,
          ...(entry.servingQuantity === undefined ? [] : [entry.servingQuantity]),
          entry.calories,
          entry.proteinG,
          entry.carbsG,
          entry.fatG,
          ...(entry.fiberG === undefined ? [] : [entry.fiberG]),
        ];
        if (!entry.id || !Number.isFinite(entry.servings) || entry.servings <= 0 || (entry.servingQuantity !== undefined && entry.servingQuantity <= 0) || numericValues.slice(1).some((value) => !Number.isFinite(value) || value < 0)) {
          notify("Nutrition values are invalid. Check servings and macro values.", "error");
          return false;
        }
        const outcome = await execute("update_nutrition_log", (current, idempotencyKey) => repository!.updateNutrition({
          entry,
          currentSnapshot: current,
          expectedVersions: { recordRevision: entry.revision ?? current.nutritionLogs.find((item) => item.id === entry.id)?.revision },
          idempotencyKey,
        }));
        return Boolean(outcome);
      },

      async saveFood(food) {
        if (!food.name.trim() || !food.servingLabel.trim() || !Number.isFinite(food.servingGrams) || food.servingGrams <= 0) {
          notify("Add a food name, serving label, and positive serving size.", "error");
          return false;
        }
        const values = [food.calories, food.proteinG, food.carbsG, food.fatG, ...(food.fiberG === undefined ? [] : [food.fiberG])];
        if (values.some((value) => !Number.isFinite(value) || value < 0)) {
          notify("Nutrition values must be finite and non-negative.", "error");
          return false;
        }
        const outcome = await execute("save_food", (current, idempotencyKey) => repository!.saveFood({ food, idempotencyKey }));
        return Boolean(outcome);
      },

      async logSavedMeal(date, slot, entries, meal, fixedKey, recipeServings) {
        if (entries.length === 0) {
          notify("This meal has no ingredients to log.", "info");
          return false;
        }
        if (entries.some((entry) => !Number.isFinite(entry.servings) || entry.servings <= 0 || [entry.calories, entry.proteinG, entry.carbsG, entry.fatG, ...(entry.fiberG === undefined ? [] : [entry.fiberG])].some((value) => !Number.isFinite(value) || value < 0))) {
          notify("This saved meal has invalid nutrition values.", "error");
          return false;
        }
        const outcome = await execute("log_saved_meal", (_current, idempotencyKey) => repository!.saveSavedMealLog({ date, slot, entries, meal, recipeServings, idempotencyKey }), fixedKey);
        return Boolean(outcome);
      },

      async updateLoggedMeal(loggedMeal, ingredients, portion) {
        const outcome = await execute("update_logged_meal", (current, idempotencyKey) => repository!.updateLoggedMeal({
          loggedMeal,
          ingredients,
          ...(portion ? { recipeServings: portion.servings, previousRecipeServings: portion.previousServings } : {}),
          currentSnapshot: current,
          expectedVersions: { recordRevision: loggedMeal.revision },
          idempotencyKey,
        }), portion?.retryKey);
        return Boolean(outcome);
      },

      async deleteLoggedMeal(loggedMealId, expectedRevision, fixedKey) {
        const current = snapshotRef.current;
        const meal = current.loggedMeals.find((item) => item.id === loggedMealId);
        if (!meal && expectedRevision === undefined) return false;
        const outcome = await execute("delete_logged_meal", (fresh, idempotencyKey) => repository!.deleteLoggedMeal({
          loggedMealId,
          expectedRevision: expectedRevision ?? fresh.loggedMeals.find((item) => item.id === loggedMealId)?.revision ?? meal!.revision,
          currentSnapshot: fresh,
          expectedVersions: { recordRevision: expectedRevision ?? fresh.loggedMeals.find((item) => item.id === loggedMealId)?.revision ?? meal!.revision },
          idempotencyKey,
        }), fixedKey);
        return Boolean(outcome);
      },

      async deleteNutrition(id, expectedRevision, fixedKey) {
        const outcome = await execute("delete_nutrition_log", (current, idempotencyKey) =>
          repository!.deleteNutrition({
            id,
            currentSnapshot: current,
            expectedVersions: {
              recordRevision: expectedRevision ?? current.nutritionLogs.find((entry) => entry.id === id)?.revision,
            },
            idempotencyKey,
          }), fixedKey,
        );
        return Boolean(outcome);
      },

      async logWeight(weightKg, date) {
        if (!Number.isFinite(weightKg) || weightKg < 35 || weightKg > 300) {
          notify("Weight must be between 35 and 300 kg.", "error");
          return;
        }
        await execute("save_weight_entry", (_current, idempotencyKey) =>
          repository!.saveWeight({ weightKg, date, idempotencyKey }),
        );
      },

      async toggleGrocery(id, week) {
        await execute("toggle_grocery_item", (current, idempotencyKey) =>
          repository!.updateGrocery({ type: "toggle", itemId: id, idempotencyKey }, nutritionWeekSnapshot(current, week)),
        );
      },

      async setGroceryQuantity(id, quantity, week, options) {
        if (!Number.isFinite(quantity) || quantity < 0 || quantity > 1_000_000) {
          notify("Quantity must be between 0 and 1,000,000.", "error");
          return false;
        }
        const outcome = await execute("set_grocery_quantity", (current, idempotencyKey) =>
          repository!.updateGrocery({ type: "quantity", itemId: id, quantity, categoryChoice: options.categoryChoice, calendarRevision: options.calendarRevision, expectedVersions: { groceryRevision: options.groceryRevision }, idempotencyKey }, nutritionWeekSnapshot(current, week)),
          options.idempotencyKey,
        );
        if (outcome?.groceryItem && outcome.previousCategory !== outcome.groceryItem.category) notify(groceryCategoryMessage(outcome.groceryItem, "moved"));
        return Boolean(outcome);
      },

      async removeGroceryItem(id, week) {
        const outcome = await execute("remove_grocery_item", (current, idempotencyKey) =>
          repository!.updateGrocery({ type: "remove", itemId: id, idempotencyKey }, nutritionWeekSnapshot(current, week)),
        );
        return Boolean(outcome);
      },

      async addCustomGrocery(name, quantity, unit, week, categoryChoice, submission) {
        const outcome = await execute("add_custom_grocery_item", (current, idempotencyKey) =>
          repository!.addCustomGrocery({ name, quantity, unit, categoryChoice, ...(submission ? { expectedVersions: { groceryRevision: submission.groceryRevision }, calendarRevision: submission.calendarRevision } : {}), currentSnapshot: week ? { ...nutritionWeekSnapshot(current, week), grocery: week.grocery ?? { id: `gl-${week.weekOf}`, weekOf: week.weekOf, items: [] } } : current, idempotencyKey }),
          submission?.idempotencyKey,
        );
        if (outcome?.groceryItem) notify(groceryCategoryMessage(outcome.groceryItem, "added"));
        return Boolean(outcome);
      },

      async regenerateGrocery(week) {
        await execute("regenerate_grocery", (current, idempotencyKey) =>
          repository!.regenerateGrocery({ currentSnapshot: nutritionWeekSnapshot(current, week), idempotencyKey }),
        );
      },

      async setGroceryTotalAmount(input, week) {
        if (!validGroceryCentavos(input.totalAmountCentavos) || input.weekOf !== week.weekOf) {
          notify("Enter a valid non-negative grocery amount.", "error");
          return false;
        }
        const outcome = await execute("set_grocery_total_amount", (current, key) => repository!.setGroceryTotalAmount({ ...input, idempotencyKey: key, currentSnapshot: nutritionWeekSnapshot(current, week) }), input.idempotencyKey);
        return Boolean(outcome);
      },

      async skipPlannedMeal(id, week) {
        await execute("skip_planned_meal", (current, idempotencyKey) =>
          repository!.skipPlannedMeal({ id, currentSnapshot: nutritionWeekSnapshot(current, week), idempotencyKey }),
        );
      },

      async removePlannedMeal(id, week, fixedKey) {
        const outcome = await execute("remove_planned_meal", (current, idempotencyKey) => repository!.removePlannedMeal({
          id, currentSnapshot: nutritionWeekSnapshot(current, week), idempotencyKey,
        }), fixedKey);
        return Boolean(outcome);
      },

      async resetPlan() {
        await execute("reset_plan", (current, idempotencyKey) =>
          repository!.resetPlan({ currentSnapshot: current, idempotencyKey }),
        );
      },

      async editMealPlan(mealPlan, week) {
        const outcome = await execute("edit_meal_plan", (current, idempotencyKey) =>
          repository!.editMealPlan({ mealPlan, currentSnapshot: nutritionWeekSnapshot(current, week), idempotencyKey }),
        );
        return Boolean(outcome);
      },

      async generateNutritionWeek(input, week) {
        const outcome = await execute("generate_nutrition_week", current => repository!.generateNutritionWeek({
          ...input, currentSnapshot: nutritionWeekSnapshot(current, week),
        }), input.idempotencyKey);
        return Boolean(outcome);
      },

      async addPlannedMeal(plannedMeal, newFoods, newMeal, fixedKey, week, review) {
        const outcome = await execute("add_planned_meal", (current, idempotencyKey) =>
          repository!.addPlannedMeal({ plannedMeal, newFoods, newMeal, currentSnapshot: nutritionWeekSnapshot(current, week), idempotencyKey,
            ...(review ? { reviewAcknowledged: review.reviewAcknowledged, reviewPolicyVersion: review.reviewPolicyVersion,
              expectedVersions: { profileRevision: review.profileRevision, ...(review.recipeRevision === undefined ? {} : { recordRevision: review.recipeRevision }) } } : {}),
          }),
          fixedKey,
        );
        return Boolean(outcome);
      },

      async applyWorkoutOverride(input) {
        await execute("apply_workout_override", (current, idempotencyKey) =>
          repository!.applyWorkoutOverride({ ...input, currentSnapshot: current, idempotencyKey }),
        );
      },

      async removeWorkoutOverride(input) {
        await execute("remove_workout_override", (current, idempotencyKey) =>
          repository!.removeWorkoutOverride({
            slotKey: input.slotKey,
            plannedExerciseId: input.plannedExerciseId,
            currentSnapshot: current,
            expectedVersions: { workoutPlanVersion: current.plan?.version },
            idempotencyKey,
          }),
        );
      },

      async applyProgressionDecision(input) {
        const outcome = await execute("apply_progression_decision", (current, idempotencyKey) =>
          repository!.applyProgressionDecision({ ...input, currentSnapshot: current, idempotencyKey }),
        );
        return Boolean(outcome);
      },

      async saveRecipe(input) {
        if (!input.meal.notes?.trim()) { notify("Add instructions before saving this recipe.", "error"); return false; }
        const outcome = await execute("save_recipe", (current, key) => repository!.saveRecipe({ ...input, currentSnapshot: current, idempotencyKey: key }), input.idempotencyKey);
        return Boolean(outcome);
      },

      async saveMeal(meal) {
        const outcome = await execute("save_saved_meal", (current, idempotencyKey) => repository!.saveMeal({
          meal,
          currentSnapshot: current,
          expectedVersions: {
            recordRevision: meal.revision,
            groceryRevision: current.grocery?.revision,
          },
          idempotencyKey,
        }));
        return Boolean(outcome);
      },

      async archiveMeal(mealId) {
        const meal = snapshotRef.current.savedMeals.find((candidate) => candidate.id === mealId);
        if (!meal) {
          notify("That saved meal is no longer available.", "info");
          return false;
        }
        const outcome = await execute("archive_saved_meal", (current, idempotencyKey) => repository!.archiveMeal({
          mealId,
          currentSnapshot: current,
          expectedVersions: { recordRevision: meal.revision },
          idempotencyKey,
        }));
        return Boolean(outcome);
      },

      async exportData() {
        if (pendingRef.current) {
          notify("Please wait for the current save to finish.", "info");
          return null;
        }
        if (!repository) {
          notify("Supabase is not configured for durable data.", "error");
          return null;
        }
        setPendingMutation("export_account_data");
        pendingRef.current = true;
        setError(null);
        const idempotencyKey = typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        try {
          const outcome = await repository.exportData({ idempotencyKey });
          retryRef.current = null;
          setEvents((current) => [...current, ...outcome.events].slice(-20));
          return outcome.data;
        } catch (reason: unknown) {
          const nextError = errorFromUnknown(reason);
          retryRef.current = {
            kind: "export",
            userId: snapshotRef.current.userId,
            mutationKey: idempotencyKey,
          };
          setError(nextError);
          notify(nextError.message, "error");
          return null;
        } finally {
          pendingRef.current = false;
          setPendingMutation(null);
        }
      },

      async deleteAccount() {
        const outcome = await execute("delete_account", (_current, idempotencyKey) =>
          repository!.deleteAccount({ confirmation: "DELETE", idempotencyKey }),
        );
        if (outcome) {
          const deletedUserId = snapshotRef.current.userId;
          await clearUserDrafts(deletedUserId);
          try { await supabase?.auth.signOut(); } catch { /* server deletion already completed */ }
        }
        return Boolean(outcome);
      },

      async retryLast() {
        const retry = retryRef.current;
        if (!retry) return false;
        if (retry.userId !== snapshotRef.current.userId) {
          retryRef.current = null;
          setError(null);
          notify("This saved action belongs to another account. Please start it again.", "info");
          return false;
        }
        if (retry.kind === "mutation") {
          return Boolean(await execute(
            retry.label,
            retry.operation,
            retry.reuseKey ? retry.mutationKey : undefined,
          ));
        }
        if (pendingRef.current || !repository) return false;
        setPendingMutation("export_account_data");
        pendingRef.current = true;
        setError(null);
        try {
          const outcome = await repository.exportData({ idempotencyKey: retry.mutationKey });
          retryRef.current = null;
          setEvents((current) => [...current, ...outcome.events].slice(-20));
          return true;
        } catch (reason: unknown) {
          const nextError = errorFromUnknown(reason);
          setError(nextError);
          notify(nextError.message, "error");
          return false;
        } finally {
          pendingRef.current = false;
          setPendingMutation(null);
        }
      },
    }),
    [execute, notify, repository, supabase],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      pendingMutation,
      error,
      snapshot,
      actions,
      toasts,
      events,
    }),
    [actions, error, events, hydrated, pendingMutation, snapshot, toasts],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("App context is unavailable");
  return ctx;
}

export function useAppOptional(): AppContextValue | null {
  return useContext(AppContext);
}
