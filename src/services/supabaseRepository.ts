import { hasSamePlanInputs } from "@/utility/profilePlanInputs";
import { profileAgeOnDate, validateBirthDate } from "@/utility/birthDate";
import { loadGroceryNameSuggestions } from "./grocerySuggestions";
import { loadGroceryCategoryPreferences } from "./groceryCategories";
import { classifyGroceryName, formatGroceryItemName } from "@/utility/groceryCategory";
import { loadIngredientConversions } from "./ingredientConversions";
import { normalizedRecipeNutrition, parseCookingIngredients, parseRecipeNutritionInput } from "@/utility/recipeCooking";
import { parseProvidedRecipeNutrition } from "@/utility/providedRecipeNutrition";
import { parseCookingMeasurement, parseUnmeasuredIngredients } from "@/utility/cookingMeasurement";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FOODS, foodById } from "@/constants/foods";
import { SAVED_MEALS } from "@/constants/meals";
import { generateGroceryList, mergeGroceryLists } from "@/utility/grocery";
import { validGroceryCentavos } from "@/utility/groceryAmount";
import { buildDailyTarget } from "@/utility/health";
import { generateMealPlan } from "@/utility/mealPlan";
import { targetForDate } from "@/utility/targetHistory";
import { generateWorkoutPlan } from "@/utility/plan";
import { validateDailySteps, validateDailyStepTarget } from "@/utility/dailySteps";
import { validateCustomWorkout } from "@/utility/customWorkouts";
import { validRecipeTimeMinutes } from "@/utility/recipeTime";
import { parseRecipeImage } from "@/utility/recipeImage";
import { isRecipeComplexity } from "@/utility/recipeCard";
import { parseMealSlots, validRecipeYield } from "@/utility/recipeMealSlots";
import { loadRecipeCardMetadata, setRecipeFavorite } from "./recipeCardMetadata";
import { isWeekday, startOfWeek, todayKey, weekDates } from "@/utility/dates";
import type {
  AppSnapshot,
  Food,
  Meal,
  MealPlan,
  UserProfile,
  WorkoutPlan,
  WorkoutSession,
} from "@/types/domain";
import type { Database, Json } from "@/types/database.generated";
import type {
  AbandonSessionInput,
  AddCustomGroceryInput,
  ArchiveMealInput,
  DeleteAccountInput,
  DeleteNutritionInput,
  EditMealPlanInput,
  GenerateNutritionWeekInput,
  AddPlannedMealInput,
  ExportInput,
  ExportOutcome,
  FinishSessionInput,
  GroceryMutationInput,
  GroceryRecipeSource,
  MutationOutcome,
  ConflictDetails,
  NotificationPreferenceInput,
  NutritionInput,
  UpdateNutritionInput,
  SaveFoodInput,
  SavedMealLogInput,
  SaveReviewedMealInput,
  UpdateLoggedMealInput,
  DeleteLoggedMealInput,
  OnboardingInput,
  ProfileUpdateInput,
  RegenerateGroceryInput,
  SetGroceryTotalAmountInput,
  RepositoryError,
  ResetPlanInput,
  SaveMealInput,
  SaveRecipeInput,
  SaveSessionInput,
  SkipPlannedMealInput,
  RemovePlannedMealInput,
  StartSessionInput,
  UpdateUnitsInput,
  WeightInput,
  WorkoutPlanOverrideInput,
  RemoveWorkoutOverrideInput,
  ProgressionDecisionInput,
  HistoryQuery,
  HistoryReadModel,
  NutritionWeekReadModel,
  RecipeCardReadModel,
  SetRecipeFavoriteInput,
  SaveDailyStepsInput,
  DeleteDailyStepsInput,
  CelebrationsPreferenceInput,
  DailyStepTargetInput,
  WeekStartInput,
  SelectTrainingProgramInput,
  SaveCustomWorkoutInput,
  StartCustomWorkoutInput,
  SaveCustomSessionInput,
} from "@/types/backend";
import { loadAppSnapshot, loadHistoryReadModel, loadNutritionWeekReadModel } from "@/services/supabaseSnapshot";
import type { SnapshotRepository } from "@/services/repository";

type RpcName =
  | "generate_nutrition_week"
  | "save_custom_workout"
  | "start_custom_workout"
  | "save_custom_workout_session"
  | "save_daily_steps"
  | "delete_daily_steps"
  | "set_celebrations"
  | "set_daily_step_target"
  | "set_week_start"
  | "complete_onboarding"
  | "update_profile"
  | "update_units"
  | "update_notification_preference"
  | "reset_plan"
  | "skip_planned_meal"
  | "edit_meal_plan"
  | "add_planned_meal"
  | "start_workout_session"
  | "save_workout_session"
  | "finish_workout_session"
  | "abandon_workout_session"
  | "save_nutrition_log"
  | "log_planned_meal"
  | "update_nutrition_log"
  | "save_food"
  | "log_saved_meal"
  | "save_reviewed_meal"
  | "update_logged_meal"
  | "delete_logged_meal"
  | "apply_workout_override"
  | "remove_workout_override"
  | "apply_progression_decision"
  | "delete_nutrition_log"
  | "save_weight_entry"
  | "save_saved_meal"
  | "save_recipe"
  | "archive_saved_meal"
  | "toggle_grocery_item"
  | "set_grocery_quantity"
  | "remove_grocery_item"
  | "add_custom_grocery_item"
  | "regenerate_grocery"
  | "set_grocery_total_amount"
  | "export_account_data"
  | "delete_account";

const ERROR_CODES: RepositoryError["code"][] = [
  "not_authenticated",
  "validation_failed",
  "not_found",
  "conflict",
  "stale_version",
  "idempotency_key_reused",
  "already_completed",
  "retryable",
  "internal",
];

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

const newId = (prefix: string, stableKey?: string) =>
  stableKey
    ? `${prefix}-${stableHash(stableKey)}`
    : `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;

const idempotencyKey = () => newId("idem");

function isObject(value: Json | null | undefined): value is { [key: string]: Json | undefined } {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function asRefs(value: Json | undefined): Record<string, string> {
  if (!isObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) =>
      typeof entry === "string" ? [[key, entry]] : [],
    ),
  );
}

function isExpiredAccessToken(reason: unknown): boolean {
  const message = typeof reason === "string" ? reason : reason instanceof Error ? reason.message : "";
  return /\btoken is expired\b|\bjwt expired\b/i.test(message);
}

function toRepositoryError(message: string, status?: number, detailsText?: string): RepositoryError {
  let declaredCode: RepositoryError["code"] | undefined;
  if (detailsText) {
    try {
      const parsed = JSON.parse(detailsText) as { code?: unknown };
      declaredCode = ERROR_CODES.find((candidate) => candidate === parsed.code);
    } catch { /* Older RPC errors may have plain-text details. */ }
  }
  const code = declaredCode ?? ERROR_CODES.find((candidate) => message.includes(candidate))
    // PostgREST can strip the SQLSTATE/message code from a raised RPC
    // exception and expose only the safe user-facing detail. Preserve the
    // conflict contract for the grouped-history and nutrition edit paths so
    // the shell can offer explicit reapply/refresh actions.
    ?? (message.includes("refresh before editing") ? "stale_version" : undefined)
    ?? (status === 401 || isExpiredAccessToken(message) ? "not_authenticated" : status === 0 || (status && status >= 500) ? "retryable" : "internal");
  let details: ConflictDetails | undefined;
  if (code === "stale_version" && detailsText) {
    try {
      const parsed = JSON.parse(detailsText) as Partial<ConflictDetails>;
      if (typeof parsed.entity === "string") {
        details = {
          entity: parsed.entity,
          expected: typeof parsed.expected === "number" ? parsed.expected : undefined,
          actual: typeof parsed.actual === "number" ? parsed.actual : undefined,
          refreshedSnapshotAvailable: parsed.refreshedSnapshotAvailable !== false,
        };
      }
    } catch {
      // PostgREST may expose detail as plain text; the stable error code survives.
    }
  }
  return {
    code,
    message,
    retryable: code === "retryable" || code === "conflict",
    ...(details ? { details } : {}),
  };
}

function repositoryException(error: RepositoryError): Error {
  const result = new Error(error.message);
  Object.assign(result, { repositoryError: error });
  return result;
}

function profileBundle(
  profile: UserProfile,
  effectiveDate: string,
  groceryOverride?: AppSnapshot["grocery"],
  mealPlanOverride?: MealPlan,
  planOverride?: AppSnapshot["plan"],
  workoutOverrides: AppSnapshot["workoutOverrides"] = [],
  savedMeals: Meal[] = SAVED_MEALS,
  foods: Food[] = FOODS,
) {
  profile = { ...profile, age: profileAgeOnDate(profile, effectiveDate) };
  let target: ReturnType<typeof buildDailyTarget>;
  try {
    target = buildDailyTarget(profile, effectiveDate);
  } catch (error) {
    if (error instanceof Error && error.name === "UnsupportedTargetError") {
      throw repositoryException(toRepositoryError(`validation_failed: ${error.message}`));
    }
    throw error;
  }
  const generatedPlan = planOverride ?? generateWorkoutPlan(profile, target.id, effectiveDate);
  const plan: WorkoutPlan = {
    ...generatedPlan,
    workouts: generatedPlan.workouts.map((workout) => ({
      ...workout,
      exercises: workout.exercises.map((exercise) => {
        const override = workoutOverrides.find((candidate) => candidate.plannedExerciseId === exercise.id);
        if (!override) return exercise;
        return {
          ...exercise,
          ...(override.replacementExerciseId ? { exerciseId: override.replacementExerciseId } : {}),
          ...(override.sets === undefined ? {} : { sets: override.sets }),
          ...(override.reps === undefined ? {} : { reps: override.reps }),
          ...(override.holdSeconds === undefined ? {} : { holdSeconds: override.holdSeconds }),
          ...(override.restSeconds === undefined ? {} : { restSeconds: override.restSeconds }),
        };
      }),
    })),
  };
  const mealPlan = mealPlanOverride ?? generateMealPlan(
    target.id,
    startOfWeek(effectiveDate, profile.weekStartsOn ?? 0),
    profile,
    { savedMeals, foods, dailyCalories: target.calories },
  );
  const generatedGrocery = generateGroceryList(
    mealPlan,
    savedMeals,
    foods,
    mealPlan.weekOf,
  );
  const grocery = groceryOverride
    ? mergeGroceryLists(groceryOverride, generatedGrocery)
    : generatedGrocery;

  return {
    profile,
    target,
    plan,
    mealPlan,
    grocery,
    effectiveDate,
  };
}

function sessionPayload(session: WorkoutSession, snapshot: AppSnapshot) {
  const workout = snapshot.plan?.workouts.find(
    (candidate) => candidate.id === session.plannedWorkoutId,
  );
  return {
    ...session,
    logs: session.logs.map((log, index) => ({
      ...log,
      plannedExerciseId: log.plannedExerciseId ?? workout?.exercises[index]?.id ?? log.exerciseId,
      actualExerciseId: log.exerciseId,
    })),
  };
}

function expectedVersionsForSnapshot(snapshot: AppSnapshot) {
  return {
    profileRevision: snapshot.profile?.revision,
    goalVersion: snapshot.goal?.version,
    targetVersion: snapshot.target?.version,
    workoutPlanVersion: snapshot.plan?.version,
    mealPlanVersion: snapshot.mealPlan?.version,
    groceryRevision: snapshot.grocery?.revision,
  };
}

function goalPayload(goal: OnboardingInput["goal"] | undefined) {
  return goal
    ? {
        targetWeightKg: goal.targetWeightKg,
        desiredRateKgPerWeek: goal.desiredRateKgPerWeek,
        targetDate: goal.targetDate,
        weeklyWorkoutTarget: goal.weeklyWorkoutTarget,
        skillTargets: goal.skillTargets,
      }
    : {};
}

export class SupabaseSnapshotRepository implements SnapshotRepository {
  private readonly client: SupabaseClient<Database>;
  private calendarRevision: number | undefined;

  constructor(client: SupabaseClient<Database>, calendarRevision?: number) {
    this.client = client;
    this.calendarRevision = calendarRevision;
  }

  async saveCustomWorkout(input: SaveCustomWorkoutInput): Promise<MutationOutcome> {
    const invalid = validateCustomWorkout(input.definition, input.profile);
    if (invalid) throw repositoryException(toRepositoryError(`validation_failed: ${invalid}`));
    return this.mutate("save_custom_workout", { id: input.id, expectedVersion: input.expectedVersion, definition: input.definition, idempotencyKey: input.idempotencyKey ?? idempotencyKey() }, [{ type: "custom-workout-saved", workoutId: input.id }]);
  }
  async startCustomWorkout(input: StartCustomWorkoutInput): Promise<MutationOutcome> {
    return this.mutate("start_custom_workout", { ...input, idempotencyKey: input.idempotencyKey ?? idempotencyKey() });
  }
  async saveCustomSession(input: SaveCustomSessionInput): Promise<MutationOutcome> {
    return this.mutate("save_custom_workout_session", { ...input, idempotencyKey: input.idempotencyKey ?? idempotencyKey() }, [{ type: "custom-session-saved", sessionId: input.id }]);
  }

  async saveDailySteps(input: SaveDailyStepsInput): Promise<MutationOutcome> {
    const invalid = validateDailySteps(input.date, input.steps, input.walkingMinutes);
    if (invalid) throw repositoryException(toRepositoryError(`validation_failed: ${invalid}`));
    return this.mutate("save_daily_steps", { ...input, idempotencyKey: input.idempotencyKey ?? idempotencyKey() }, [{ type: "daily-steps-saved", date: input.date }]);
  }

  async setWeekStart(input: WeekStartInput): Promise<MutationOutcome> {
    if (!isWeekday(input.weekStartsOn) || !Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
      throw repositoryException(toRepositoryError("validation_failed: Choose a weekday and refresh your profile."));
    }
    return this.mutate("set_week_start", { ...input, idempotencyKey: input.idempotencyKey ?? idempotencyKey() }, [{ type: "profile-updated" }]);
  }

  async setDailyStepTarget(input: DailyStepTargetInput): Promise<MutationOutcome> {
    const invalid = validateDailyStepTarget(input.target);
    if (invalid || !Number.isInteger(input.expectedRevision) || input.expectedRevision < 1 || input.expectedRevision > 2147483647) {
      throw repositoryException(toRepositoryError(`validation_failed: ${invalid ?? "A valid profile revision is required."}`));
    }
    await this.requireDailyStepTargetSchema();
    return this.mutate("set_daily_step_target", { ...input, idempotencyKey: input.idempotencyKey ?? idempotencyKey() }, [{ type: "profile-updated" }]);
  }

  private async requireDailyStepTargetSchema(): Promise<void> {
    const { error, status } = await this.client.from("profiles").select("daily_step_target").limit(0);
    if (error) {
      const missingColumn = error.code === "42703" || error.code === "PGRST204" || error.message.includes("daily_step_target");
      throw repositoryException(toRepositoryError(missingColumn
        ? "validation_failed: Daily step targets are not available on this database yet. Your draft is retained; the database update must be rolled out first."
        : error.message, status, error.details));
    }
  }

  async deleteDailySteps(input: DeleteDailyStepsInput): Promise<MutationOutcome> {
    const invalid = validateDailySteps(input.date, 0);
    if (invalid) throw repositoryException(toRepositoryError(`validation_failed: ${invalid}`));
    return this.mutate("delete_daily_steps", { ...input, idempotencyKey: input.idempotencyKey ?? idempotencyKey() }, [{ type: "daily-steps-deleted", date: input.date }]);
  }

  async setCelebrations(input: CelebrationsPreferenceInput): Promise<MutationOutcome> {
    return this.mutate("set_celebrations", { ...input, idempotencyKey: input.idempotencyKey ?? idempotencyKey() }, [{ type: "profile-updated" }]);
  }

  async selectTrainingProgram(input: SelectTrainingProgramInput): Promise<MutationOutcome> {
    const profile = input.currentSnapshot.profile;
    if (!profile || !["calisthenics", "pilates"].includes(input.program)) throw repositoryException(toRepositoryError("validation_failed: choose an available program"));
    const goal = input.currentSnapshot.goal;
    return this.updateProfile({ ...input, profile: { ...profile, trainingProgram: input.program }, goal: goal ?? undefined });
  }

  async load(): Promise<AppSnapshot | null> {
    let originalUserId: string | null = null;
    const read = async () => {
      const { data, error } = await this.client.auth.getClaims();
      if (error) throw repositoryException(toRepositoryError(error.message, error.status));
      const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
      originalUserId ??= userId;
      if (originalUserId && userId !== originalUserId) {
        throw repositoryException(toRepositoryError("Your account changed. Reload to continue.", 401));
      }
      const snapshot = userId ? await loadAppSnapshot(this.client, userId) : null;
      this.calendarRevision = snapshot?.profile?.calendarRevision;
      return snapshot;
    };
    try {
      return await read();
    } catch (reason) {
      if (!isExpiredAccessToken(reason)) throw reason;
      // A skewed device clock can leave a server-expired token locally valid.
      // Retry only this read, once, after the authority refreshes the session.
      const { data, error } = await this.client.auth.refreshSession();
      if (error) throw repositoryException(toRepositoryError(error.message, error.status));
      if (!data.session) return null;
      if (originalUserId && data.session.user.id !== originalUserId) {
        throw repositoryException(toRepositoryError("Your account changed. Reload to continue.", 401));
      }
      return read();
    }
  }

  async loadHistory(query: HistoryQuery = {}): Promise<HistoryReadModel> {
    const { data, error } = await this.client.auth.getClaims();
    if (error) throw repositoryException(toRepositoryError(error.message, error.status));
    const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    if (!userId) throw repositoryException(toRepositoryError("not_authenticated", 401));
    try {
      return await loadHistoryReadModel(this.client, userId, query);
    } catch (reason: unknown) {
      throw repositoryException(toRepositoryError(reason instanceof Error ? `validation_failed: ${reason.message}` : "retryable: history could not be loaded"));
    }
  }

  loadGroceryNameSuggestions(query: string, groupId?: string) { return loadGroceryNameSuggestions(this.client, query, groupId); }

  loadGroceryCategoryPreferences(groupId?: string) { return loadGroceryCategoryPreferences(this.client, groupId); }

  async loadGroceryRecipeSources(weekOf: string, itemId: string, shared: boolean): Promise<GroceryRecipeSource[]> {
    const { data, error } = await this.client.rpc("get_grocery_recipe_sources", { p_week_of: weekOf, p_item_id: itemId, p_shared: shared });
    if (error || !Array.isArray(data)) throw new Error("Recipe sources could not be loaded.");
    return data.map(recipe => {
      if (!recipe || typeof recipe !== "object" || Array.isArray(recipe) || typeof recipe.id !== "string" || typeof recipe.name !== "string") {
        throw new Error("Recipe sources could not be loaded.");
      }
      return { id: recipe.id, name: recipe.name };
    });
  }

  loadIngredientConversions(foodIds: string[]) {
    return loadIngredientConversions(this.client, foodIds);
  }

  loadRecipeCardMetadata(asOfDate: string): Promise<RecipeCardReadModel> {
    return loadRecipeCardMetadata(this.client, asOfDate);
  }

  loadNutritionWeek(weekOf: string): Promise<NutritionWeekReadModel> {
    return loadNutritionWeekReadModel(this.client, weekOf);
  }

  setRecipeFavorite(input: SetRecipeFavoriteInput): Promise<RecipeCardReadModel> {
    return setRecipeFavorite(this.client, input);
  }

  private async mutate(
    name: RpcName,
    payload: Record<string, unknown>,
    events: MutationOutcome["events"] = [],
  ): Promise<MutationOutcome> {
    const { data, error, status } = await this.client.rpc(name, {
      p_payload: { calendarRevision: this.calendarRevision, ...payload } as Json,
    });
    if (error) {
      throw repositoryException(toRepositoryError(error.message, status, error.details));
    }

    const result = isObject(data) ? data : {};
    const snapshot = await this.load();
    if (!snapshot) {
      throw repositoryException(toRepositoryError("not_authenticated", 401));
    }

    return {
      snapshot,
      events,
      resultRefs: asRefs(result.result_refs),
      groceryItem: isObject(result.result_refs) ? result.result_refs.groceryItem as unknown as import("@/types/domain").GroceryItem | undefined : undefined,
      previousCategory: isObject(result.result_refs) && typeof result.result_refs.previousCategory === "string" ? result.result_refs.previousCategory : undefined,
    };
  }

  private async requireBirthDateSchema(profile: UserProfile): Promise<void> {
    if (!profile.birthDate) return;
    const invalid = validateBirthDate(profile.birthDate, todayKey());
    if (invalid) throw repositoryException(toRepositoryError(`validation_failed: ${invalid}`));
    const { error, status } = await this.client.from("profiles").select("birth_date").limit(0);
    if (error) throw repositoryException(toRepositoryError("validation_failed: Birthday storage is not available yet. Your draft is retained; apply the database update first.", status));
  }

  async completeOnboarding(input: OnboardingInput): Promise<MutationOutcome> {
    await this.requireBirthDateSchema(input.profile);
    const invalidTarget = validateDailyStepTarget(input.profile.dailyStepTarget);
    if (invalidTarget) throw repositoryException(toRepositoryError(`validation_failed: ${invalidTarget}`));
    if (input.profile.dailyStepTarget !== undefined || input.currentSnapshot.profile?.dailyStepTarget !== undefined) {
      await this.requireDailyStepTargetSchema();
    }
    // Onboarding's blank optional field explicitly clears a previous selection.
    // Other profile paths preserve omission for older clients and unrelated edits.
    const profile = { ...input.profile, dailyStepTarget: input.profile.dailyStepTarget ?? null };
    if (input.profile.targetEligibility === "unsupported") {
      return this.mutate(
        "complete_onboarding",
        {
          profile,
          effectiveDate: todayKey(),
          ...goalPayload(input.goal),
          expectedVersions: input.expectedVersions ?? expectedVersionsForSnapshot(input.currentSnapshot),
          idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
        },
        [{ type: "profile-updated" }],
      );
    }
    const bundle = profileBundle(input.profile, todayKey(), input.currentSnapshot.grocery, undefined, undefined, input.currentSnapshot.workoutOverrides, input.currentSnapshot.savedMeals, input.currentSnapshot.foods);
    return this.mutate(
      "complete_onboarding",
      {
        ...bundle,
        profile,
        ...goalPayload(input.goal),
        expectedVersions: input.expectedVersions ?? expectedVersionsForSnapshot(input.currentSnapshot),
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [
        { type: "profile-updated" },
        { type: "target-updated", targetId: bundle.target.id },
        { type: "plan-generated", planId: bundle.plan.id },
      ],
    );
  }

  async updateProfile(input: ProfileUpdateInput): Promise<MutationOutcome> {
    await this.requireBirthDateSchema(input.profile);
    const invalidTarget = validateDailyStepTarget(input.profile.dailyStepTarget);
    if (invalidTarget) throw repositoryException(toRepositoryError(`validation_failed: ${invalidTarget}`));
    if (input.profile.dailyStepTarget !== undefined) await this.requireDailyStepTargetSchema();
    const profileOnly = Boolean(
      input.currentSnapshot.profile && hasSamePlanInputs(input.currentSnapshot.profile, input.profile),
    );
    if (profileOnly) {
      return this.mutate(
        "update_profile",
        {
          profile: { ...input.profile, age: input.currentSnapshot.profile!.age },
          effectiveDate: todayKey(),
          profileOnly: true,
          expectedVersions: input.expectedVersions ?? {
            profileRevision: input.currentSnapshot.profile?.revision,
          },
          idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
        },
        [{ type: "profile-updated" }],
      );
    }
    if (input.profile.targetEligibility === "unsupported") {
      return this.mutate(
        "update_profile",
        {
          profile: input.profile,
          effectiveDate: todayKey(),
          ...goalPayload(input.goal),
          expectedVersions: input.expectedVersions ?? expectedVersionsForSnapshot(input.currentSnapshot),
          idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
        },
        [{ type: "profile-updated" }],
      );
    }
    const bundle = profileBundle(input.profile, todayKey(), input.currentSnapshot.grocery, undefined, undefined, input.currentSnapshot.workoutOverrides, input.currentSnapshot.savedMeals, input.currentSnapshot.foods);
    return this.mutate(
      "update_profile",
      { ...bundle, ...goalPayload(input.goal), expectedVersions: input.expectedVersions ?? expectedVersionsForSnapshot(input.currentSnapshot), idempotencyKey: input.idempotencyKey ?? idempotencyKey() },
      [
        { type: "profile-updated" },
        { type: "target-updated", targetId: bundle.target.id },
        { type: "plan-generated", planId: bundle.plan.id },
      ],
    );
  }

  async updateUnits(input: UpdateUnitsInput): Promise<MutationOutcome> {
    if (!input.currentSnapshot.profile) {
      throw repositoryException(toRepositoryError("validation_failed: profile is required"));
    }
    const profile = { ...input.currentSnapshot.profile, units: input.units };
    // Eligibility metadata is preserved server-side for a display-unit edit;
    // omitting it also keeps the shared validator from treating this as a new
    // health-screening decision for an unsupported profile.
    const profilePayload = {
      ...profile,
      targetEligibility: undefined,
      eligibilityVersion: undefined,
    };
    return this.mutate(
      "update_units",
      {
        profile: profilePayload,
        profileOnly: true,
        expectedVersions: input.expectedVersions ?? { profileRevision: input.currentSnapshot.profile.revision },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [{ type: "profile-updated" }],
    );
  }

  async startSession(input: StartSessionInput): Promise<MutationOutcome> {
    const mutationKey = input.idempotencyKey ?? idempotencyKey();
    const session: WorkoutSession = {
      id: newId("ws", input.idempotencyKey),
      plannedWorkoutId: input.workoutId,
      plannedPlanVersion: input.currentSnapshot.plan?.version,
      date: todayKey(),
      startedAt: new Date().toISOString(),
      status: "in_progress",
      logs: [],
    };
    return this.mutate("start_workout_session", {
      session,
      expectedVersions: input.expectedVersions ?? { workoutPlanVersion: input.currentSnapshot.plan?.version },
      idempotencyKey: mutationKey,
    });
  }

  async saveSession(input: SaveSessionInput): Promise<MutationOutcome> {
    return this.mutate("save_workout_session", {
      session: sessionPayload(input.session, input.currentSnapshot),
      expectedVersions: input.expectedVersions ?? { workoutPlanVersion: input.currentSnapshot.plan?.version },
      idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
    });
  }

  async finishSession(input: FinishSessionInput): Promise<MutationOutcome> {
    const outcome = await this.mutate("finish_workout_session", {
      session: sessionPayload(input.session, input.currentSnapshot),
      finishedAt: new Date().toISOString(),
      expectedVersions: input.expectedVersions ?? { workoutPlanVersion: input.currentSnapshot.plan?.version },
      idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
    });
    const sessionStatus = outcome.resultRefs?.session_status;
    return {
      ...outcome,
      events: [
        {
          type:
            sessionStatus === "completed"
              ? "workout-completed"
              : "workout-partially-logged",
          sessionId: input.session.id,
        },
      ],
    };
  }

  async abandonSession(input: AbandonSessionInput): Promise<MutationOutcome> {
    return this.mutate("abandon_workout_session", {
      session: { id: input.sessionId },
      expectedVersions: input.expectedVersions ?? { workoutPlanVersion: input.currentSnapshot.plan?.version },
      idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
    });
  }

  async saveNutrition(input: NutritionInput): Promise<MutationOutcome> {
    const mutationKey = input.idempotencyKey ?? idempotencyKey();
    const id = newId("nl", input.idempotencyKey);
    const food = input.entry.foodId ? foodById(input.entry.foodId) : undefined;
    const entry = {
      ...input.entry,
      id,
      servingQuantity: input.entry.servingQuantity ?? (food?.unit === "piece" ? input.entry.servings : input.entry.servings * (food?.servingGrams ?? 1)),
      servingUnit: input.entry.servingUnit ?? food?.unit ?? "serving",
      sourceVersion: input.entry.sourceVersion ?? food?.sourceVersion ?? "",
      preparationBasis: "as_labeled",
      valueSource: input.entry.valueSource ?? (food?.valueSource ?? "user_provided"),
    };
    return this.mutate(
      entry.plannedMealId ? "log_planned_meal" : "save_nutrition_log",
      { ...(entry.plannedMealId ? { kind: "food", plannedMealId: entry.plannedMealId, expectedMealPlanVersion: input.expectedMealPlanVersion, ...(input.singlePlannedPortion ? { singlePlannedPortion: true } : {}) } : {}), entry, idempotencyKey: mutationKey },
      [{ type: "nutrition-entry-saved", entryId: id }],
    );
  }

  async updateNotificationPreference(input: NotificationPreferenceInput): Promise<MutationOutcome> {
    return this.mutate(
      "update_notification_preference",
      {
        enabled: input.enabled,
        expectedVersions: input.expectedVersions ?? { profileRevision: input.currentSnapshot.profile?.revision },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [{ type: "notification-preference-updated" }],
    );
  }

  async updateNutrition(input: UpdateNutritionInput): Promise<MutationOutcome> {
    const food = input.entry.foodId ? foodById(input.entry.foodId) : undefined;
    const entry = {
      ...input.entry,
      servingQuantity: input.entry.servingQuantity ?? (food?.unit === "piece" ? input.entry.servings : input.entry.servings * (food?.servingGrams ?? 1)),
      servingUnit: input.entry.servingUnit ?? food?.unit ?? "serving",
      sourceVersion: input.entry.sourceVersion ?? food?.sourceVersion ?? "",
      preparationBasis: input.entry.preparationBasis ?? "unknown",
      valueSource: input.entry.valueSource ?? (food?.valueSource ?? "user_provided"),
    };
    return this.mutate(
      "update_nutrition_log",
      {
        entry,
        expectedVersions: input.expectedVersions ?? {
          recordRevision: input.currentSnapshot?.nutritionLogs.find((item) => item.id === input.entry.id)?.revision,
        },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [{ type: "nutrition-entry-saved", entryId: input.entry.id }],
    );
  }

  async saveFood(input: SaveFoodInput): Promise<MutationOutcome> {
    const foodId = input.food.id ?? newId("food", input.idempotencyKey);
    return this.mutate(
      "save_food",
      { food: { ...input.food, id: foodId }, idempotencyKey: input.idempotencyKey ?? idempotencyKey() },
    );
  }

  async deleteNutrition(input: DeleteNutritionInput): Promise<MutationOutcome> {
    return this.mutate(
      "delete_nutrition_log",
      {
        nutritionLogId: input.id,
        expectedVersions: input.expectedVersions ?? {
          recordRevision: input.currentSnapshot?.nutritionLogs.find((entry) => entry.id === input.id)?.revision,
        },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
    );
  }

  async saveWeight(input: WeightInput): Promise<MutationOutcome> {
    const mutationKey = input.idempotencyKey ?? idempotencyKey();
    const id = newId("we", input.idempotencyKey);
    return this.mutate(
      "save_weight_entry",
      {
        entry: { id, date: input.date, weightKg: input.weightKg },
        idempotencyKey: mutationKey,
      },
      [{ type: "weight-entry-added", entryId: id }],
    );
  }

  async updateGrocery(
    input: GroceryMutationInput,
    currentSnapshot: AppSnapshot,
  ): Promise<MutationOutcome> {
    const functionName: RpcName =
      input.type === "toggle"
        ? "toggle_grocery_item"
        : input.type === "quantity"
          ? "set_grocery_quantity"
          : "remove_grocery_item";
    const payload: Record<string, unknown> = {
      itemId: input.itemId,
      grocery: currentSnapshot.grocery,
      weekOf: currentSnapshot.grocery?.weekOf,
      expectedVersions: input.expectedVersions ?? { groceryRevision: currentSnapshot.grocery?.revision ?? 0 },
      idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
    };
    if (input.type === "quantity") {
      if (!Number.isFinite(input.quantity) || input.quantity < 0 || input.quantity > 1_000_000) {
        throw Object.assign(new Error("Quantity must be between 0 and 1,000,000."), { repositoryError: { code: "validation_failed", message: "Quantity must be between 0 and 1,000,000.", retryable: false } satisfies RepositoryError });
      }
      payload.quantity = input.quantity;
      if (input.categoryChoice) { payload.category = input.categoryChoice.category; if (input.categoryChoice.preference) payload.categoryPreference = input.categoryChoice.preference; }
      // Only identity belongs in a retry payload; refreshed item content must not change its hash.
      payload.grocery = currentSnapshot.grocery ? { id: currentSnapshot.grocery.id, weekOf: currentSnapshot.grocery.weekOf } : null;
      if (input.calendarRevision !== undefined) payload.calendarRevision = input.calendarRevision;
    }
    return this.mutate(functionName, payload, [
      { type: "grocery-list-updated", listId: currentSnapshot.grocery?.id ?? "" },
    ]);
  }

  async addCustomGrocery(input: AddCustomGroceryInput): Promise<MutationOutcome> {
    const mutationKey = input.idempotencyKey ?? idempotencyKey();
    const item = {
      id: newId("gi-custom", input.idempotencyKey),
      name: formatGroceryItemName(input.name),
      category: input.categoryChoice?.category ?? classifyGroceryName(input.name),
      unit: input.unit,
      generatedQuantity: input.quantity,
      quantity: input.quantity,
      checked: false,
      custom: true,
    };
    return this.mutate(
      "add_custom_grocery_item",
      {
        grocery: input.currentSnapshot.grocery ? { id: input.currentSnapshot.grocery.id, weekOf: input.currentSnapshot.grocery.weekOf } : null,
        expectedVersions: input.expectedVersions ?? { groceryRevision: input.currentSnapshot.grocery?.revision ?? 0 },
        ...(input.calendarRevision === undefined ? {} : { calendarRevision: input.calendarRevision }),
        weekOf: input.currentSnapshot.grocery?.weekOf,
        item,
        ...(input.categoryChoice?.preference ? { categoryPreference: input.categoryChoice.preference } : {}),
        idempotencyKey: mutationKey,
      },
      [
        {
          type: "grocery-list-updated",
          listId: input.currentSnapshot.grocery?.id ?? "",
        },
      ],
    );
  }

  async regenerateGrocery(input: RegenerateGroceryInput): Promise<MutationOutcome> {
    if (!input.currentSnapshot.grocery) throw repositoryException(toRepositoryError("validation_failed: choose a grocery week first"));
    return this.mutate(
      "regenerate_grocery",
      {
        grocery: input.currentSnapshot.grocery,
        weekOf: input.currentSnapshot.grocery.weekOf,
        expectedVersions: input.expectedVersions ?? { groceryRevision: input.currentSnapshot.grocery.revision ?? 0, ...(input.currentSnapshot.mealPlan ? { mealPlanVersion: input.currentSnapshot.mealPlan.version } : {}) },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [
        {
          type: "grocery-list-updated",
          listId: input.currentSnapshot.grocery?.id ?? "",
        },
      ],
    );
  }

  async setGroceryTotalAmount(input: SetGroceryTotalAmountInput): Promise<MutationOutcome> {
    if (!validGroceryCentavos(input.totalAmountCentavos) || !Number.isInteger(input.calendarRevision) || input.calendarRevision < 1 || !Number.isInteger(input.expectedVersions.groceryRevision) || input.expectedVersions.groceryRevision! < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(input.weekOf) || startOfWeek(input.weekOf, input.currentSnapshot.profile?.weekStartsOn ?? 0) !== input.weekOf) {
      throw repositoryException(toRepositoryError("validation_failed: choose a valid grocery week and amount"));
    }
    return this.mutate("set_grocery_total_amount", {
      weekOf: input.weekOf,
      totalAmountCentavos: input.totalAmountCentavos,
      calendarRevision: input.calendarRevision,
      // The calendar guard uses this context key; mutable read data is not retry identity.
      grocery: null,
      expectedVersions: input.expectedVersions,
      idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
    }, [{ type: "grocery-list-updated", listId: input.currentSnapshot.grocery?.id ?? `gl-${input.weekOf}` }]);
  }

  async skipPlannedMeal(input: SkipPlannedMealInput): Promise<MutationOutcome> {
    if (!input.currentSnapshot.profile || !input.currentSnapshot.mealPlan) {
      throw repositoryException(toRepositoryError("validation_failed: profile and meal plan are required"));
    }
    const mealPlan = {
      ...input.currentSnapshot.mealPlan,
      meals: input.currentSnapshot.mealPlan.meals.map((meal) =>
        meal.id === input.id ? { ...meal, skipped: !meal.skipped } : meal,
      ),
    };
    return this.editMealPlan({ ...input, mealPlan });
  }

  async removePlannedMeal(input: RemovePlannedMealInput): Promise<MutationOutcome> {
    const current = input.currentSnapshot;
    if (!current.mealPlan?.meals.some(meal => meal.id === input.id)) throw repositoryException(toRepositoryError("not_found: Planned meal is no longer available. Refresh this day."));
    if ([...current.nutritionLogs, ...current.loggedMeals].some(log => log.plannedMealId === input.id)) throw repositoryException(toRepositoryError("conflict: This meal has already been logged. Edit its saved entry instead."));
    return this.editMealPlan({ ...input, removePlannedMealId: input.id, mealPlan: { ...current.mealPlan, meals: current.mealPlan.meals.filter(meal => meal.id !== input.id) } });
  }

  async resetPlan(input: ResetPlanInput): Promise<MutationOutcome> {
    if (!input.currentSnapshot.profile) {
      throw repositoryException(toRepositoryError("validation_failed: profile is required"));
    }
    const bundle = profileBundle(
      input.currentSnapshot.profile,
      todayKey(),
      input.currentSnapshot.grocery,
      undefined,
      undefined,
      input.currentSnapshot.workoutOverrides,
      input.currentSnapshot.savedMeals,
      input.currentSnapshot.foods,
    );
    return this.mutate(
      "reset_plan",
      { ...bundle, expectedVersions: input.expectedVersions ?? expectedVersionsForSnapshot(input.currentSnapshot), idempotencyKey: input.idempotencyKey ?? idempotencyKey() },
      [{ type: "plan-generated", planId: bundle.plan.id }],
    );
  }

  async saveSavedMealLog(input: SavedMealLogInput): Promise<MutationOutcome> {
    const mutationKey = input.idempotencyKey ?? idempotencyKey();
    const entries = input.entries.map((entry, index) => {
      const food = entry.foodId ? foodById(entry.foodId) : undefined;
      return {
        ...entry,
        id: newId("nl", `${mutationKey}:${index}:${entry.foodId ?? entry.customName ?? "entry"}`),
        servingQuantity: entry.servingQuantity ?? (food?.unit === "piece" ? entry.servings : entry.servings * (food?.servingGrams ?? 1)),
        servingUnit: entry.servingUnit ?? food?.unit ?? "serving",
        sourceVersion: entry.sourceVersion ?? food?.sourceVersion ?? "",
        preparationBasis: "as_labeled" as const,
      };
    });
    if (input.meal) {
      return this.saveReviewedMeal({
        date: input.date,
        slot: input.slot,
        name: input.meal.name,
        sourceMode: "saved_meal",
        recipeServings: input.recipeServings,
        meal: input.meal,
        ingredients: entries,
        idempotencyKey: mutationKey,
      });
    }
    return this.mutate(
      "log_saved_meal",
      { date: input.date, slot: input.slot, entries, idempotencyKey: mutationKey },
      [{ type: "meal-logged", entryIds: entries.map((entry) => entry.id) }],
    );
  }

  async saveReviewedMeal(input: SaveReviewedMealInput): Promise<MutationOutcome> {
    const mutationKey = input.idempotencyKey ?? idempotencyKey();
    const loggedMealId = `logged-meal-${stableHash(`${mutationKey}:${input.date}:${input.slot}`)}`;
    const ingredients: SaveReviewedMealInput["ingredients"] = input.ingredients.map((entry, index) => ({
      ...entry,
      ingredientOrder: index + 1,
      valueSource: entry.valueSource,
    }));
    return this.mutate(
      input.plannedMealId ? "log_planned_meal" : "save_reviewed_meal",
      {
        ...(input.plannedMealId ? { kind: "meal", plannedMealId: input.plannedMealId, expectedMealPlanVersion: input.expectedMealPlanVersion, ...(input.singlePlannedPortion ? { singlePlannedPortion: true } : {}) } : {}),
        date: input.date,
        slot: input.slot,
        name: input.name,
        sourceMode: input.sourceMode,
        ...(input.recipeServings === undefined ? {} : { recipeServings: input.recipeServings }),
        ...(input.assumptions ? { assumptions: input.assumptions } : {}),
        loggedMealId,
        meal: input.meal,
        ingredients,
        idempotencyKey: mutationKey,
      },
      [{ type: "logged-meal-saved", loggedMealId, entryIds: [] }],
    );
  }

  async updateLoggedMeal(input: UpdateLoggedMealInput): Promise<MutationOutcome> {
    const mutationKey = input.idempotencyKey ?? idempotencyKey();
    return this.mutate(
      "update_logged_meal",
      {
        loggedMeal: input.loggedMeal,
        ...(input.recipeServings === undefined ? {} : { recipeServings: input.recipeServings }),
        ...(input.previousRecipeServings === undefined ? {} : { previousRecipeServings: input.previousRecipeServings }),
        ingredients: input.ingredients.map((entry, index) => ({ ...entry, ingredientOrder: index + 1 })),
        expectedVersions: input.expectedVersions ?? { recordRevision: input.loggedMeal.revision },
        idempotencyKey: mutationKey,
      },
      [{ type: "logged-meal-saved", loggedMealId: input.loggedMeal.id, entryIds: [] }],
    );
  }

  async deleteLoggedMeal(input: DeleteLoggedMealInput): Promise<MutationOutcome> {
    return this.mutate(
      "delete_logged_meal",
      {
        loggedMealId: input.loggedMealId,
        expectedVersions: input.expectedVersions ?? { recordRevision: input.expectedRevision },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
    );
  }

  async editMealPlan(input: EditMealPlanInput): Promise<MutationOutcome> {
    if (!input.currentSnapshot.mealPlan) {
      throw repositoryException(toRepositoryError("validation_failed: meal plan is required"));
    }
    const mealsById = new Map(
      [...SAVED_MEALS, ...input.currentSnapshot.savedMeals].map((meal) => [meal.id, meal]),
    );
    const foodsById = new Map(
      [...FOODS, ...input.currentSnapshot.foods].map((food) => [food.id, food]),
    );
    const generatedGrocery = generateGroceryList(
      input.mealPlan,
      [...mealsById.values()],
      [...foodsById.values()],
      input.mealPlan.weekOf,
    );
    const existingGrocery = input.currentSnapshot.grocery?.weekOf === input.mealPlan.weekOf ? input.currentSnapshot.grocery : null;
    const grocery = existingGrocery
      ? mergeGroceryLists(existingGrocery, generatedGrocery)
      : generatedGrocery;
    return this.mutate(
      "edit_meal_plan",
      {
        ...(input.removePlannedMealId ? { removePlannedMealId: input.removePlannedMealId } : {}),
        mealPlan: input.mealPlan,
        grocery,
        expectedVersions: input.expectedVersions ?? {
          mealPlanVersion: input.currentSnapshot.mealPlan.version,
          groceryRevision: existingGrocery?.revision ?? 0,
        },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [
        { type: "plan-edited", planId: input.mealPlan.id },
        { type: "grocery-list-updated", listId: grocery.id },
      ],
    );
  }

  async generateNutritionWeek(input: GenerateNutritionWeekInput): Promise<MutationOutcome> {
    if (!input.reviewAcknowledged || input.reviewPolicyVersion !== "advisory_v1") throw repositoryException(toRepositoryError("validation_failed: Refresh and acknowledge the current generation review."));
    const current = input.currentSnapshot;
    if (!input.selectedDates?.length || new Set(input.selectedDates).size !== input.selectedDates.length || input.selectedDates.some(date => !weekDates(input.weekOf).includes(date)) || input.assignments.some(row => !input.selectedDates.includes(row.date)) || !input.assignments.length || input.assignments.length > 28 || startOfWeek(input.weekOf, current.profile?.weekStartsOn ?? 0) !== input.weekOf) {
      throw repositoryException(toRepositoryError("validation_failed: Review the selected week and generated meals."));
    }
    const existing = current.mealPlan?.weekOf === input.weekOf ? current.mealPlan : null;
    const target = targetForDate(current.nutritionWeekTargets ?? (current.target ? [current.target] : []), input.assignments[0].date);
    if (!existing && (!target || target.safetyOutcome === "unsupported_population")) {
      throw repositoryException(toRepositoryError("validation_failed: Set an eligible daily goal before generating a plan."));
    }
    const mealPlan: MealPlan = { ...(existing ?? { id: `mp-${input.weekOf}`, version: 1, weekOf: input.weekOf, targetId: target!.id, meals: [] }),
      meals: [...(existing?.meals ?? []), ...input.assignments] };
    const generated = generateGroceryList(mealPlan, current.savedMeals, current.foods, input.weekOf);
    const grocery = current.grocery?.weekOf === input.weekOf ? mergeGroceryLists(current.grocery, generated) : generated;
    return this.mutate("generate_nutrition_week", { reviewAcknowledged: input.reviewAcknowledged, reviewPolicyVersion: input.reviewPolicyVersion, weekOf: input.weekOf, selectedDates: input.selectedDates, recipes: input.recipes, assignments: input.assignments,
      mealPlan, grocery, expectedVersions: input.expectedVersions, idempotencyKey: input.idempotencyKey ?? idempotencyKey() },
      [{ type: "plan-edited", planId: mealPlan.id }, { type: "grocery-list-updated", listId: grocery.id }]);
  }

  async addPlannedMeal(input: AddPlannedMealInput): Promise<MutationOutcome> {
    const { plannedMeal, currentSnapshot } = input;
    if ((input.reviewAcknowledged !== undefined || input.reviewPolicyVersion !== undefined)
      && (input.reviewAcknowledged !== true || input.reviewPolicyVersion !== "advisory_v1")) {
      throw repositoryException(toRepositoryError("validation_failed: Refresh the selected portion and its planning warnings."));
    }
    const weekOf = startOfWeek(plannedMeal.date, currentSnapshot.profile?.weekStartsOn ?? 0);
    const currentPlan = currentSnapshot.mealPlan?.weekOf === weekOf ? currentSnapshot.mealPlan : null;
    const target = targetForDate(currentSnapshot.nutritionWeekTargets, plannedMeal.date)
      ?? (currentSnapshot.target?.effectiveDate && currentSnapshot.target.effectiveDate <= plannedMeal.date ? currentSnapshot.target : null);
    if (!currentPlan && (!target || target.safetyOutcome === "unsupported_population")) {
      throw repositoryException(toRepositoryError("validation_failed: Set an eligible daily goal before adding a planned meal. Logging remains available."));
    }
    if (!weekDates(weekOf).includes(plannedMeal.date) || !["breakfast", "lunch", "dinner", "snack"].includes(plannedMeal.slot)) {
      throw repositoryException(toRepositoryError("validation_failed: choose a valid day and meal slot"));
    }
    const mealPlan: MealPlan = currentPlan
      ? { ...currentPlan, meals: [...currentPlan.meals, plannedMeal] }
      : { id: `mp-${weekOf}`, version: 1, weekOf, targetId: target!.id, meals: [plannedMeal] };
    const foods = [...FOODS, ...currentSnapshot.foods, ...(input.newFoods ?? [])];
    const meals = [...SAVED_MEALS, ...currentSnapshot.savedMeals, ...(input.newMeal ? [input.newMeal] : [])];
    const generatedGrocery = generateGroceryList(mealPlan, meals, foods, weekOf);
    const existingGrocery = currentSnapshot.grocery?.weekOf === weekOf ? currentSnapshot.grocery : null;
    const grocery = existingGrocery ? mergeGroceryLists(existingGrocery, generatedGrocery) : generatedGrocery;
    return this.mutate("add_planned_meal", {
      mealPlan, plannedMeal, grocery,
      ...(input.reviewAcknowledged === undefined ? {} : { reviewAcknowledged: input.reviewAcknowledged, reviewPolicyVersion: input.reviewPolicyVersion }),
      newFoods: input.newFoods ?? [],
      ...(input.newMeal ? { newMeal: input.newMeal } : {}),
      expectedVersions: {
        ...(currentPlan ? { mealPlanVersion: currentPlan.version } : { mealPlanVersion: 0 }),
        ...(existingGrocery ? { groceryRevision: existingGrocery.revision } : {}),
        ...input.expectedVersions,
      },
      idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
    }, [
      { type: "plan-edited", planId: mealPlan.id },
      { type: "grocery-list-updated", listId: grocery.id },
    ]);
  }

  async applyWorkoutOverride(input: WorkoutPlanOverrideInput): Promise<MutationOutcome> {
    if (!input.currentSnapshot.profile || !input.currentSnapshot.plan) {
      throw repositoryException(toRepositoryError("validation_failed: profile and plan are required"));
    }
    return this.mutate(
      "apply_workout_override",
      {
        slotKey: input.slotKey,
        plannedExerciseId: input.plannedExerciseId,
        replacementExerciseId: input.replacementExerciseId,
        sets: input.sets,
        reps: input.reps,
        holdSeconds: input.holdSeconds,
        restSeconds: input.restSeconds,
        expectedVersions: input.expectedVersions ?? { workoutPlanVersion: input.currentSnapshot.plan.version },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [{ type: "plan-edited", planId: input.currentSnapshot.plan.id }],
    );
  }

  async removeWorkoutOverride(input: RemoveWorkoutOverrideInput): Promise<MutationOutcome> {
    if (!input.currentSnapshot.profile || !input.currentSnapshot.plan) {
      throw repositoryException(toRepositoryError("validation_failed: profile and plan are required"));
    }
    return this.mutate(
      "remove_workout_override",
      {
        slotKey: input.slotKey,
        plannedExerciseId: input.plannedExerciseId,
        expectedVersions: input.expectedVersions ?? { workoutPlanVersion: input.currentSnapshot.plan.version },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [{ type: "workout-override-removed", planId: input.currentSnapshot.plan.id }],
    );
  }

  async applyProgressionDecision(input: ProgressionDecisionInput): Promise<MutationOutcome> {
    if (!input.currentSnapshot.profile || !input.currentSnapshot.plan) {
      throw repositoryException(toRepositoryError("validation_failed: profile and plan are required"));
    }
    const outcome = await this.mutate(
      "apply_progression_decision",
      {
        slotKey: input.slotKey,
        plannedExerciseId: input.plannedExerciseId,
        action: input.action,
        decision: input.decision,
        ruleVersion: input.ruleVersion,
        sourceSessionIds: input.sourceSessionIds,
        replacementExerciseId: input.replacementExerciseId,
        sets: input.sets,
        reps: input.reps,
        holdSeconds: input.holdSeconds,
        restSeconds: input.restSeconds,
        expectedVersions: input.expectedVersions ?? { workoutPlanVersion: input.currentSnapshot.plan.version },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [],
    );
    return {
      ...outcome,
      events: [{
        type: "progression-decision-saved",
        decisionId: outcome.resultRefs?.decision_id ?? input.idempotencyKey ?? "decision",
      }],
    };
  }

  async saveRecipe(input: SaveRecipeInput): Promise<MutationOutcome> {
    if (input.meal.providedNutrition) {
      if (!parseProvidedRecipeNutrition(input.meal.providedNutrition)) throw repositoryException(toRepositoryError("validation_failed: Enter valid provided recipe macros."));
      const { error, status } = await this.client.from("meals").select("provided_nutrition").limit(0);
      if (error) throw repositoryException(toRepositoryError(error.code === "42703" || error.code === "PGRST204"
        ? "validation_failed: Provided recipe macros need the database update. Your draft is retained; retry after the update is applied."
        : error.message, status, error.details));
    }
    if (!isRecipeComplexity(input.meal.complexity)) throw repositoryException(toRepositoryError("validation_failed: Choose Easy, Medium, or Hard complexity."));
    if (!input.meal.notes?.trim()) throw repositoryException(toRepositoryError("validation_failed: Instructions are required."));
    if (input.meal.totalTimeMinutes !== undefined && !validRecipeTimeMinutes(input.meal.totalTimeMinutes)) {
      throw repositoryException(toRepositoryError("validation_failed: Recipe time must be nonnegative whole minutes."));
    }
    const { error, status } = await this.client.from("meals").select("reference,total_time_minutes,complexity").limit(0);
    if (error) {
      const missingColumn = error.code === "42703" || error.code === "PGRST204";
      throw repositoryException(toRepositoryError(missingColumn
        ? "validation_failed: Recipe saving needs the database update. Your draft is retained; try again after the update is applied."
        : error.message, status, error.details));
    }
    if (input.catalog) await this.requireCatalogControls();
    return this.persistMeal(input, "save_recipe", input.newFoods);
  }

  async saveMeal(input: SaveMealInput): Promise<MutationOutcome> {
    return this.persistMeal(input, "save_saved_meal");
  }

  private async requireCatalogControls(): Promise<void> {
    const { error, status } = await this.client.from("recipe_catalog_preferences").select("revision").limit(0);
    if (error) throw repositoryException(toRepositoryError(error.code === "42P01" || error.code === "PGRST205"
      ? "validation_failed: Predefined recipe controls need the database update. Your draft is retained; retry after the update is applied."
      : error.message, status, error.details));
  }

  private async persistMeal(input: SaveMealInput | SaveRecipeInput, operation: "save_recipe" | "save_saved_meal", newFoods: Food[] = []): Promise<MutationOutcome> {
    if (input.meal.cookingIngredients !== undefined && !parseCookingIngredients(input.meal.cookingIngredients) || input.meal.nutritionInput !== undefined && !parseRecipeNutritionInput(input.meal.nutritionInput) || input.meal.nutritionInput?.method === "provided" && !normalizedRecipeNutrition(input.meal.nutritionInput, input.meal.servings)) {
      throw repositoryException(toRepositoryError("validation_failed: Check cooking ingredients and recipe nutrition."));
    }
    if (!validRecipeYield(input.meal.servings) || input.meal.mealSlots !== undefined &&
      (!input.meal.mealSlots.length || parseMealSlots(input.meal.mealSlots).length !== input.meal.mealSlots.length)) {
      throw repositoryException(toRepositoryError("validation_failed: Use a whole recipe yield from 1 to 10,000 and select at least one meal."));
    }
    if (input.meal.ingredients.some(item => item.cookingMeasurement !== undefined && !parseCookingMeasurement(item.cookingMeasurement))
      || input.meal.unmeasuredIngredients !== undefined && !parseUnmeasuredIngredients(input.meal.unmeasuredIngredients)
      || input.meal.nutritionNotes !== undefined && (typeof input.meal.nutritionNotes !== "string" || input.meal.nutritionNotes.length > 10000)) {
      throw repositoryException(toRepositoryError("validation_failed: Check recipe cooking measurements and nutrition notes."));
    }
    if (input.meal.ingredients.some(item => item.cookingMeasurement !== undefined) || input.meal.unmeasuredIngredients !== undefined || input.meal.nutritionNotes !== undefined) {
      const checks = await Promise.all([
        this.client.from("meals").select("unmeasured_ingredients,nutrition_notes").limit(0),
        this.client.from("meal_ingredients").select("cooking_measurement").limit(0),
      ]);
      for (const { error, status } of checks) if (error) throw repositoryException(toRepositoryError(error.code === "42703" || error.code === "PGRST204"
        ? "validation_failed: Cooking measurements need the database update. Your draft is retained; retry after the update is applied."
        : error.message, status, error.details));
    }
    if (input.meal.complexity !== undefined && !isRecipeComplexity(input.meal.complexity)) {
      throw repositoryException(toRepositoryError("validation_failed: Choose a supported recipe complexity."));
    }
    if (input.meal.image !== undefined && input.meal.image !== null && !parseRecipeImage(input.meal.image)) {
      throw repositoryException(toRepositoryError("validation_failed: Choose a valid recipe image or reset to the default."));
    }
    if (input.meal.image !== undefined) {
      const { error, status } = await this.client.from("meals").select("image").limit(0);
      if (error) throw repositoryException(toRepositoryError(error.code === "42703" || error.code === "PGRST204"
        ? "validation_failed: Recipe images need the database update. Your draft is retained; retry after the update is applied."
        : error.message, status, error.details));
    }
    if (input.meal.totalTimeMinutes !== undefined && !validRecipeTimeMinutes(input.meal.totalTimeMinutes)) {
      throw repositoryException(toRepositoryError("validation_failed: Recipe time must be nonnegative whole minutes."));
    }
    if (operation === "save_saved_meal" && input.meal.complexity !== undefined) {
      const { error, status } = await this.client.from("meals").select("complexity").limit(0);
      if (error) throw repositoryException(toRepositoryError(error.code === "42703" || error.code === "PGRST204"
        ? "validation_failed: Recipe complexity needs the database update. Your draft is retained; retry after the update is applied."
        : error.message, status, error.details));
    }
    const savedMeals = [...input.currentSnapshot.savedMeals.filter((meal) => meal.id !== input.meal.id), input.meal];
    const foods = [...new Map([...FOODS, ...input.currentSnapshot.foods, ...newFoods].map((food) => [food.id, food])).values()];
    const previousMeal = input.currentSnapshot.savedMeals.find(meal => meal.id === input.meal.id);
    // New unplanned recipes and metadata-only edits do not change grocery requirements.
    const newUnplannedRecipe = !previousMeal && !("catalog" in input && input.catalog)
      && !input.currentSnapshot.mealPlan?.meals.some(meal => meal.mealId === input.meal.id);
    const unchangedGroceryBasis = newUnplannedRecipe || previousMeal && newFoods.length === 0 && previousMeal.servings === input.meal.servings
      && JSON.stringify(previousMeal.cookingIngredients) === JSON.stringify(input.meal.cookingIngredients)
      && previousMeal.ingredients.length === input.meal.ingredients.length && previousMeal.ingredients.every((item, index) => {
        const next = input.meal.ingredients[index];
        return item.foodId === next.foodId && Math.round(item.servings * 1000) === Math.round(next.servings * 1000);
      });
    const grocery = unchangedGroceryBasis || !input.currentSnapshot.grocery || !input.currentSnapshot.mealPlan
      || input.currentSnapshot.grocery.weekOf !== input.currentSnapshot.mealPlan.weekOf ? null
      : mergeGroceryLists(
          input.currentSnapshot.grocery,
          generateGroceryList(input.currentSnapshot.mealPlan, savedMeals, foods, input.currentSnapshot.mealPlan.weekOf),
        );
    const expectedVersions = { ...(input.expectedVersions ?? {
      recordRevision: input.meal.revision,
      groceryRevision: input.currentSnapshot.grocery?.revision,
    }) };
    // No grocery write means no grocery concurrency dependency. In particular,
    // JSON null is not an omitted value in the legacy authorized save function.
    if (!grocery) delete expectedVersions.groceryRevision;
    return this.mutate(
      operation,
      {
        meal: operation === "save_recipe"
          ? { ...input.meal, totalTimeMinutes: input.meal.totalTimeMinutes ?? null }
          : input.meal,
        ...(operation === "save_recipe" ? { newFoods } : {}),
        ...("catalog" in input && input.catalog ? { catalog: input.catalog } : {}),
        ...(grocery ? { grocery } : {}),
        expectedVersions,
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [
        { type: "meal-saved", mealId: input.meal.id },
        ...(grocery ? [{ type: "grocery-list-updated" as const, listId: grocery.id }] : []),
      ],
    );
  }

  async archiveMeal(input: ArchiveMealInput): Promise<MutationOutcome> {
    const meal = input.currentSnapshot?.savedMeals.find(meal => meal.id === input.mealId);
    if (meal?.isSystem) await this.requireCatalogControls();
    return this.mutate(
      "archive_saved_meal",
      {
        mealId: input.mealId,
        ...(meal?.isSystem ? { catalogPreferenceRevision: meal.catalogPreferenceRevision ?? 0 } : {}),
        expectedVersions: input.expectedVersions ?? {
          recordRevision: input.currentSnapshot?.savedMeals.find((meal) => meal.id === input.mealId)?.revision,
        },
        idempotencyKey: input.idempotencyKey ?? idempotencyKey(),
      },
      [{ type: "meal-archived", mealId: input.mealId }],
    );
  }

  async exportData(input: ExportInput = {}): Promise<ExportOutcome> {
    const { data, error } = await this.client.rpc("export_account_data", {
      p_payload: { idempotencyKey: input.idempotencyKey ?? idempotencyKey() },
    });
    if (error) {
      throw repositoryException(toRepositoryError(error.message));
    }
    const result = isObject(data) ? data : {};
    return {
      data: (result.data ?? null) as import("@/types/backend").AccountExport | null,
      events: [{ type: "data-exported" }],
    };
  }

  async deleteAccount(input: DeleteAccountInput): Promise<MutationOutcome> {
    if (input.confirmation !== "DELETE") {
      throw repositoryException(toRepositoryError("validation_failed: type DELETE to confirm"));
    }
    const result = await this.client.rpc("delete_account", {
      p_payload: { idempotencyKey: input.idempotencyKey ?? idempotencyKey() },
    });
    if (result.error) throw repositoryException(toRepositoryError(result.error.message));
    return {
      snapshot: {
        schemaVersion: 1,
        userId: "",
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
      },
      events: [{ type: "data-erased" }],
      resultRefs: asRefs(isObject(result.data) ? result.data.result_refs : undefined),
    };
  }
}

export function createSupabaseRepository(
  client: SupabaseClient<Database>,
  calendarRevision?: number,
): SnapshotRepository {
  return new SupabaseSnapshotRepository(client, calendarRevision);
}
