# Cali - Exercise and Meal Planner Engineering Architecture

> **Purpose:** Define the stable client, backend, security, persistence, testing, and delivery standards that every feature must follow.
>
> **Product contract:** [`FEATURES.md`](./FEATURES.md)
> **Design contract:** [`DESIGN.md`](./DESIGN.md)
> **Agent workflow:** [`AGENTS.md`](./AGENTS.md)

## MVP-3 technical handover — 2026-10-04

The MVP-3 Context/repository intents, authorized RPCs, generated types, bounded
target-date read model, step revisions, and immutable custom routine/session
snapshots are implemented. Seven forward migrations were applied to shared Cali
with authorization on 2026-10-01; all 46 history versions and 12 schema fingerprint
categories matched at that checkpoint. Preserve these applied migration files;
corrections require a new forward migration and the normal safety preflight.

Local database, repository, browser, and build evidence is dated 2026-10-01.
PR #3 merged MVP-3 into `main` on 2026-10-04; candidate and resulting-main CI
passed. CI uses a disposable database and does not repeat the shared-schema
verification. Hosted app deployment, hosted Auth configuration, staging email
delivery, final hosted acceptance, and release sign-off remain pending.
Browser tests mock external nutrition providers; local Mailpit delivery is real. Neither
establishes staging SMTP readiness. [`MVP3_HANDOVER.md`](./MVP3_HANDOVER.md)
records the remaining gates, operational constraints, and commit/file manifest;
[`MVP_Priority_Matrix.md`](./MVP_Priority_Matrix.md) retains the detailed audit.

## Architecture Baseline

The first release is a single-user, responsive web application backed by
Supabase. The architecture must provide authenticated workout planning, workout
logging, nutrition logging, grocery management, and progress review in browser
viewports from narrow mobile widths through desktop widths. The application may
be installed as a Progressive Web App (PWA), but PWA capabilities are
progressive enhancements rather than requirements for core logging or durable
writes. Supabase is the authoritative source of truth for durable user data in
the MVP. Browser storage may cache read models and preserve recoverable drafts,
but it is not a competing source of truth.

### Current auth-first boundary

The initialized scaffold requires a configured Supabase project and authenticated
identity before product routes are available. The browser/server clients,
session-refresh Proxy, PKCE callback route, auth pages, authenticated RPC
repository, RLS migrations, snapshot hydration, export, deletion, and the
atomic saved-meal logging path are implemented. Browser storage is limited to
recoverable form/session drafts and never replaces Supabase authority.
Trusted production nutrition data, protected AI extraction, and the serving/
correction boundary are implemented through Supabase Edge Functions and
forward migrations. The selected USDA release, server-side secrets, linked
migration rollout, and authenticated provider evidence are recorded in
`MVP_Priority_Matrix.md`; public deployment and production Auth configuration
remain separate launch gates.

### Client

- Next.js App Router with the selected current stable Next.js release
- React and React DOM versions supported by that Next.js release
- Strict TypeScript with `typescript`, `@types/node`, `@types/react`, and
  `@types/react-dom`
- ESLint with `eslint` and `eslint-config-next`
- Tailwind CSS with `tailwindcss`, `postcss`, and the compatible PostCSS
  integration (`@tailwindcss/postcss` for Tailwind CSS 4)
- React Context for focused UI-facing application state
- `@supabase/supabase-js` for Supabase access and `@supabase/ssr` for
  request-aware browser/server authentication clients
- `zod` for input, API response, and AI candidate validation at boundaries
- `lucide-react` for accessible web interface icons
- [`@bryllim/workout-guide`](https://www.npmjs.com/package/@bryllim/workout-guide) for framework-neutral exercise metadata and assets
- CSS transitions and Web Animations API for motion, with reduced-motion
  handling; do not add a native animation runtime
- `idb` or an equivalent small IndexedDB wrapper only if recoverable drafts or
  rebuildable read models require a typed browser persistence helper

### Optional PWA and testing packages

- Next.js built-in `src/app/manifest.ts` support for the web app manifest; this
  does not require an additional package. The manifest must define the app
  name, short name, description, `start_url`, standalone display mode, theme
  colors, and installable 192px and 512px icons.
- `@serwist/next` and `serwist` only when service-worker precaching or offline
  navigation is implemented; they must not cache unsaved authenticated
  mutations as if they were persisted
- Vitest, Testing Library, `jsdom`, and Playwright for utility, component, and
  browser-flow verification
- `web-push` only if the later web-push notification feature is implemented;
  keep it server-side and out of the browser bundle

The following native-only dependencies are not part of the Next.js client:
Expo, React Native, NativeWind, React Native Reanimated, Worklets,
`react-native-safe-area-context`, `@expo/vector-icons`, `expo-audio`,
`expo-haptics`, `expo-secure-store`, `expo-sqlite`, native cache modules,
`react-native-svg`, and native Lottie packages. Use semantic HTML, CSS,
browser storage, and web-compatible packages instead.

### Backend

Supabase is required for MVP authentication and durable data. Use the existing
technology choices:

- Supabase Auth for authenticated identity
- Supabase Postgres for durable user data
- Transactional Postgres RPCs for authoritative authenticated mutations
- RLS, explicit grants/revokes, and ownership checks for client-accessible data
- Supabase Edge Functions for AI and other integrations requiring server secrets or orchestration
- pgTAP tests for database security and domain invariants
- Generated TypeScript database contracts in `src/types/database.generated.ts`

AI requests may require a network connection, but manual workout and nutrition
drafts must be preserved across request failures. Always inspect source code,
migrations, and tests before assuming a planned or architecture statement
reflects current implementation.

### Next.js and Supabase session boundary

- Create a browser client with `createBrowserClient` for Client Components and a
  request-scoped server client with `createServerClient` for Server Components,
  Server Actions, and Route Handlers.
- Add the selected Next.js release's `proxy.ts` equivalent at the application
  boundary. Its matcher must refresh expiring Supabase cookies, propagate the
  refreshed cookies to the browser, and apply the cache headers required by
  `@supabase/ssr`.
- Use `supabase.auth.getClaims()` to authorize protected routes, reads, and
  server mutations. Use `getUser()` when a fresh server-confirmed user record
  is required. Do not use an unvalidated `getSession()` result for server-side
  authorization.
- Use the documented PKCE callback flow for browser authentication and keep
  the callback route within the authorized server boundary.
- Authenticated pages, RSC responses, Route Handlers, and Server Action
  responses must not be cached by ISR, a CDN, or a service worker. Use dynamic
  rendering and private/no-store behavior where required so session cookies and
  user data cannot cross accounts.

## Product Architecture and Runtime Data Flow

The application protects this product loop:

1. Set up a profile and goal.
2. Receive an editable weekly workout and meal plan.
3. Complete workouts and log food.
4. Review progress and adjust the next plan.

The authenticated Supabase repository is the primary MVP path. Browser storage
is a read-through cache and draft-recovery mechanism, not an offline authority.

```mermaid
flowchart LR
    UI["Routes and components"] --> Actions["Typed Context intents"]
    Actions --> Repository["Repository boundary"]
    Repository --> Remote["Supabase RPC or Edge Function"]
    Remote --> DB["Postgres authoritative user data"]
    Repository --> Browser["Cookies, IndexedDB, Cache Storage"]
    Remote --> Outcome["Typed outcome + refreshed app snapshot"]
    Browser -. cached reads and recoverable drafts .-> Outcome
    Outcome --> Context["Focused Context slices"]
    Context --> UI
    Outcome --> ReadModels["Focused history and statistics read models"]
```

Routes and components express user intent. They do not implement health
calculations, progression rules, nutrition totals, persistence, or durable
mutations. Repositories validate inputs, execute the authenticated Supabase
operation, and return a typed outcome with refreshed state. Browser cache and
draft recovery must never make an unsaved or stale mutation appear persisted.

## Source of Truth and Ownership Rules

| Data kind | Owner | Examples |
|-----------|-------|----------|
| User inputs and preferences | Supabase repository and Postgres | `UserProfile`, unit preference, `notificationsEnabled`, dietary pattern, equipment |
| Goals and target assumptions | Supabase repository and Postgres | `Goal`, `DailyTarget`, effective date, calculation assumptions |
| Authored catalogs | Versioned constants or trusted catalog read models | `Exercise`, trusted `Food` records |
| Planned prescriptions | Supabase repository and Postgres snapshots | `WorkoutPlan`, `PlannedWorkout`, `PlannedExercise`, `MealPlan`, `PlannedMeal` |
| Actual workout facts | Supabase repository and Postgres history | `WorkoutSession`, `ExerciseLog`, notes, RPE |
| Actual nutrition facts | Supabase repository and Postgres history | `NutritionLog`, `LoggedMeal`, serving, source, source version, confidence, date |
| User observations | Supabase repository and Postgres history | `WeightEntry` |
| Daily movement observations | Supabase repository and Postgres | `DailyStepEntry`, optional walking minutes, local date, revision |
| Custom prescriptions and actuals | Supabase repository and Postgres | Immutable `CustomWorkout` versions and separately saved `CustomWorkoutSession` snapshots |
| Grocery state | Supabase repository and Postgres list state | `GroceryList`, `GroceryItem`, checked and edited values |
| Derived domain state | Pure utilities and selectors | BMR, BMI, TDEE, totals, trends, completion status, recommendations |
| Pending AI candidates | Feature-local draft state until confirmation | Extracted foods, matches, assumptions, confidence |
| UI presentation state | Component/route or browser-local cache | Open modal, chart range, active form draft, current tab |
| Server integrations and secrets | Edge Functions or protected services | AI provider, nutrition provider, export/delete orchestration |
| Focused read models | Typed repository services | History pages, statistics, grocery data, account export |

Browser cache is not authoritative. Do not store derived state when it can be
recomputed reliably from durable facts. Do not put presentation-only state or
unconfirmed AI candidates in the durable app snapshot.

### Plan and target versioning

- `UserProfile` stores user inputs and preferences, not derived health values.
- Optional `UserProfile.birthDate` maps to nullable owner-only `profiles.birth_date`.
  Existing numeric `age` is a compatibility snapshot of the last confirmed
  profile/target update. Old age-only profiles/payloads remain supported, and
  omitted birthdays preserve stored dates. Never fabricate dates from saved age.
  New onboarding requires a complete birthday; recoverable drafts store nullable
  day/month/year selections and preserve other fields from legacy drafts.
- Pure calendar utilities derive completed years from local `YYYY-MM-DD` keys,
  with March 1 for February 29 in non-leap years and an 18–100 supported range.
  Full profile/target RPCs validate birthday/age consistency using the mutation's
  local effective-date key. New target assumptions retain that age and date.
  Local midnight/resume refreshes presentation only; it creates no mutation.
  Name/unit-only edits preserve the saved age and plan versions even after an
  anniversary; explicit calculation-input updates use current birthday-derived age.
- Owner export includes birthday. Group member read models and provider inputs
  use explicit allowlists without birthday. Group planning fingerprints exclude
  birth_date and profile bookkeeping revision/timestamp so a birthday-only edit
  with unchanged calculation inputs does not invalidate a group preview.
- `Goal` and `DailyTarget` retain the assumptions and effective dates used to create a target.
- Updating a target creates a new target version and does not rewrite historical summaries.
- Name and display-unit edits use the profile-only mutation path: they bump the
  profile revision without regenerating targets or plan snapshots. Body, goal,
  training, or nutrition-preference changes create only the affected future
  versions.
- `WorkoutPlan`, `PlannedWorkout`, and `PlannedExercise` represent a versioned prescription.
- Generating or editing a future plan creates a new plan version or immutable snapshot.
- Planned exercise and planned meal slots carry stable `slotKey`/order values;
  overrides and same-slot meal additions follow those identities across
  versions rather than internal row IDs.
- Accepted/rejected progression decisions retain a rule version and source
  session IDs. Applying or removing an override clones a future plan and never
  rewrites completed session snapshots.
- `WorkoutSession` and `ExerciseLog` retain the planned value shown at the time and the actual value recorded by the user.
- Nutrition records retain source, source version, assumptions, confidence, serving units, preparation basis, and date.
- Weight entries retain the original user-entered value and unit; trends do not replace observations.
- Plan regeneration must preserve explicit user substitutions and edits according to a documented merge policy.

## Client Organization

The source layout follows these responsibilities:

```text
src/
├── app/           # App Router layouts, routes, loading/error states, and route handlers
├── proxy.ts       # Supabase session refresh and request-boundary checks
├── components/    # Reusable cross-route UI and meaningful UI behavior
├── constants/     # Exercise/food catalogs, definitions, asset metadata, theme values
├── contexts/      # Focused app-state providers and hooks
├── hooks/         # Shared browser lifecycle or application hooks
├── lib/supabase/  # Browser and request-scoped server Supabase clients
├── services/      # Repositories, AI clients, caches, and domain-facing remote calls
├── styles/        # Global styles and helpers not expressible through utility classes
├── types/         # Domain, backend, generated database, and environment contracts
└── utility/       # Pure calculations, plan rules, validation, and selectors
```

Rules:

- Keep the root `src/app/layout.tsx` focused on metadata, global styles, and
  root providers. Keep route files focused on composition and data boundaries.
- Reusable visual primitives belong in `src/components/`.
- Route-specific composition remains with the route segment.
- Pure calculations and deterministic domain rules belong in `src/utility/`.
- Repository calls, storage access, cache access, AI response parsing, and remote calls belong in `src/services/`.
- Shared contracts belong in `src/types/`.
- Exercise and authored nutrition definitions belong in `src/constants/`.
- Use Server Components for server-owned reads by default and Client
  Components only where browser interactivity or client state is required.
- Use route handlers or Server Actions only as authenticated orchestration
  boundaries; authoritative durable mutations still go through authorized
  Supabase RPCs or Edge Functions.
- Create a new folder or architectural layer only when real behavior requires it.
- Do not add Redux, a second global state library, speculative routing layers, or speculative service layers alongside the existing Context/repository architecture.

## Context and State Management

- Context is the UI-facing state layer. The repository remains the authority for durable mutations and the domain utilities remain the authority for pure rules.
- Keep Context slices focused so unrelated consumers do not rerender for every state change.
- Expose intent-based actions such as `updateProfile`, `updateGoal`, `generateWorkoutPlan`, `editMealPlan`, `completeWorkout`, `saveNutritionEntry`, `updateWeight`, and `updateGroceryList`.
- Routes and components must not calculate BMR, TDEE, macros, nutrition totals, progression, trends, or completion status for persistence.
- Store durable facts such as profile inputs, target versions, plan snapshots, session records, logs, recipes, grocery edits, and weight entries.
- Derive health estimates, totals, progress, trends, and recommendations through pure helpers from durable facts.
- Use functional, immutable state updates.
- Keep active form drafts, selected chart ranges, modal visibility, and open screens out of durable domain state.
- Keep unconfirmed AI extraction results in feature-local draft state. A separate confirmed intent must create a nutrition record.
- Planned-meal editing is a versioned snapshot mutation: `editMealPlan` sends
  trusted food/meal references and expected meal-plan/grocery versions, while
  the RPC recalculates persisted nutrition metadata and returns a refreshed
  snapshot. It never rewrites completed nutrition logs.
- `addPlannedMeal` is a separate intent for a confirmed daily candidate. Its
  `add_planned_meal` RPC checks the selected week, owned eligible target,
  current plan version, and idempotency key; it can create a first weekly plan
  or copy a plan into a new version. Any newly reviewed reusable food or recipe,
  the planned row, and grocery reconciliation commit together. Eaten entries
  continue through the nutrition-save RPC and never mutate that plan version.
- Guided meal entry searches recipes through typed `searchRecipes` suggestions
  using the shared named-item ranker; recipes remain Meal records. A pure
  `recipePortion` guard resolves every ingredient and scales amounts before
  preview and grouped logging. Supplied macros bypass ingredient estimates.
  The guided editor has a stable top-level component identity so Context save
  feedback does not remount recoverable input. Its account/date/slot draft stores
  a stable recipe ID, reviewed revision/content token, servings text, fixed log
  key and planning key/reference. Resolve current snapshot contents at display
  and confirmation; stale contents require explicit renewed review. Serialize
  draft writes and retain the submitted identity before sending. Both
  `logSavedMeal` and `addPlannedMeal` accept optional fixed keys through the
  existing authorized actions. No RPC/schema/type change was made for search.
  The forward migration `20261013020142_prefer_provided_recipe_plan_nutrition.sql`
  corrects authoritative planning normalization: stored supplied macros override
  ingredient sums for new/edited prescriptions, with recipe-revision provenance
  and unknown fiber omitted. The private constraint trigger rejects unverified
  supplied macros in historical enforced carb-limited plans. New advisory_v1
  generation permits usable supplied values with review warnings. Existing ownership, grants,
  plan-version checks and retries remain in force; no tables/public RPCs change.
  It does not rewrite prior prescriptions or eaten history. The authorized linked
  rollout has 70 matching migrations and 12 matching schema groups; evidence is
  recorded in SUPABASE_SETUP.md section 13. Presentation-only selection
  derives from the selected food/recipe and reports review visibility to the
  parent; it is not another durable draft field. One slot-local editor is mounted
  at a time with the existing account/date/slot draft identity. Selection hides
  search/results without discarding their state, and focus waits for the review
  or search field to mount. Close/success focus return waits for pending controls
  to re-enable. Food-review saving also disables parent entry controls, and queued
  draft writes finish before authoritative-success cleanup.
- Direct food/recipe selection uses the shared `MealEntryContent` portion panel,
  `SelectedMealActions`, `MealEntryWarnings` and pure `mealEntryReview`. Source
  details and uncertainty are visible before the first Log meal/Add to plan
  actions. Manual and AI authoring retain their review stages. The old second
  `RecipePortionReview` stage is removed. Account/date/slot drafts retain selected
  identity, contents/revision, portions, submitted planned-row ID and fixed keys.
  Network failures reuse those keys; changed selections/portions or refreshed
  plan/profile/grocery bases start a new intent. A matching authoritative planned
  row completes recovery after a lost success response.
- Direct logging from a planned row uses the authenticated `log_planned_meal`
  wrapper around the existing food or grouped-meal save path. The wrapper
  checks the current owned plan version, date, slot, and reference, then stores
  the stable planned-meal app ID on the saved history record in the same
  transaction. The day view hides a planned item while any linked history
  exists; deleting the last linked log reveals it without editing the plan or
  groceries. Independent logs have no planned-meal link.
  Planned, grouped Eaten and standalone Eaten entries share a presentation-only
  `MealRow`. Planned macro pills and the Planned daily summary use stored
  prescription fields only. Missing values remain unavailable/partial rather
  than being recalculated from current references. Unresolved placeholder zeros
  are unavailable, not nutrition. Eaten pills continue reading saved logs.
  Saved meals retain recipe cards and favorite metadata; changing row layout does
  not persist or recalculate plans, recipes, groceries or eaten history.
- Saved-recipe Eaten corrections use a servings-only presentation and the existing
  authorized `update_logged_meal` endpoint. `logged_meals.recipe_servings` stores
  the actual portion, independently of recipe yield or ingredient food servings.
  Optional domain fields retain compatibility with older cached snapshots.
  The save wrapper records the portion inside the original logging transaction;
  its separate receipt prevents an original log retry from overwriting a later
  correction. A servings correction locks the owner-scoped parent, checks its
  original revision and retry intent, and scales existing child nutrition,
  quantities and estimate ranges together. IDs, sources and planned linkage stay
  intact. It never derives history from current food or recipe macros.
  Legacy recovery requires all ingredient quantities to share one recipe ratio,
  or a canonical source-provided recipe-serving snapshot. Unknown bases require
  the owner's explicit previous portion; there is no migration backfill.
  Older ingredient-editor callers retain their endpoint behavior and invalidate
  stored recipe portions after editing ingredients. Helpers and compatibility
  implementations remain private; no direct table writes or new public RPC are
  granted. The UI freezes the original snapshots/revision while editing and
  preserves both input and retry key across failed or lost-response saves.
- Saved-meal edits use `saveMeal`; when the active grocery read model is
  supplied, recipe persistence and grocery reconciliation commit in the same
  authorized transaction. `archiveMeal` soft-deletes owned recipes so
  historical planned references remain resolvable.
- Recipe authoring uses the separate typed `saveRecipe` intent and authorized
  `save_recipe` RPC. New custom/provider foods, recipe ingredients, instructions
  (`Meal.notes`), optional `Meal.reference`/`Meal.totalTimeMinutes`, manual `Meal.complexity`, and grocery reconciliation commit
  atomically. Ownership, expected revisions, explicit grants, and stable retry
  keys remain authoritative. Ordinary `saveMeal`/logging compatibility keeps
  instructions optional; recipe authoring requires nonblank instructions and
  trusted or user-provided nutrition. References are nullable text, with legacy
  source URLs copied by a forward migration. Drafts include units, review and
  custom input, stable ingredient/recipe IDs, base revisions, and the pending
  save key. Stale drafts require an explicit review/rebase before reapplication.
  Cooking metadata is optional on `RecipeIngredient`, separate from canonical
  `foodId`/nutrition `servings`. Ordered `meal_ingredients.cooking_measurement`
  JSON stores kind (amount/range/unmeasured), original display text, quantities,
  unit, optional/preparation notes and confirmed grams per unit. Nullable
  `meals.unmeasured_ingredients` stores cooking items without nutrition records;
  `nutrition_notes` stores assumptions separately from preparation instructions.
  Pure helpers validate metadata, use upper-range quantities and resolve only
  supported or explicitly confirmed conversions. Legacy records fall back to
  available grams/pieces. Whole-recipe quantities remain fixed when yield changes;
  source-provided per-serving macros remain independent.
  The existing private saved-meal transaction wraps its compatible implementation
  with the established lock order, owner checks, revision checks and idempotency
  claim. It validates cooking/canonical quantity agreement before commit. Unknown
  conversions and inconsistent payloads roll back the entire save. Older payloads
  preserve metadata only when ordered canonical ingredients are unchanged;
  changed ingredients clear incompatible metadata. No new public RPC or direct
  writes are granted. Snapshot, weekly reads and row-based export carry the
  fields, including permitted archived references. Authoring checks both table
  contracts so an older backend cannot silently drop measurements. Draft fields
  are optional additions, retaining older unit text and retry identity. Active
  tabs remain presentation-only and reset to Details without discarding drafts.
  A shared pure conversion resolver normalizes aliases, explicit numeric serving
  bases and recipe-specific gram weights. It derives household volume ratios
  only from an ingredient-specific density: 5 ml/tsp, 15 ml/tbsp, 240 ml/cup.
  Exact saved target factors precede derived factors. Unit changes convert lower
  and upper quantities together, retaining full precision and the same canonical
  food servings within database numeric precision. Quantity edits deliberately
  change the amount; source-provided macros remain independent.
  Optional `CookingMeasurement.conversionBases` stores all completed alternate
  measures in ingredient metadata; `pendingConversion` remains draft-only.
  Pending steps do not
  alter the submitted measurement or renew its retry identity; confirmation
  creates the changed save intent. Completed conversions persist through the
  existing cooking metadata. The ingredient transaction trigger remembers verified
  factors in owner-only `ingredient_conversions`, excluding automatic frozen plan
  snapshots. Explicit personal copies learn normally. Library records retain food
  identity and source descriptions independently of recipe/food lifetimes; owner
  deletion cascades and account export includes the library. The initial backfill
  reads owned recipes including archived ones, without rewriting their prescriptions.
  `loadIngredientConversions(foodIds)` calls the bounded authenticated
  `get_ingredient_conversions(text[])` RPC. Its private implementation unions only
  the caller's library, defaults and currently accessible active group recipes;
  other members' retained private libraries stay private. Exact provider ID,
  compatible source version/revision, record type and preparation define provider
  identity, including snapshot_fdc_id; other foods require their stable owner/app
  identity and source/preparation basis. Matching never uses ingredient names.
  Conflicts are reviewed, equivalent factors use relative tolerance 1e-6, and
  known current-ingredient factors precede library candidates and trusted fallback.
  Client lookup has a ten-second abort signal and never overwrites a changed draft,
  account or closed editor. Pending manual confirmation remains usable on failure.
  Library writes share the recipe transaction and per-owner/food/unit advisory
  coordination; retries and concurrent equivalent saves cannot duplicate entries.
  Recipe authoring and groceries share g/kg/mg/oz/lb/ml/l/tsp/tbsp/cup/piece
  (l displays as L; counts display pc/pcs). Draft preparation normalizes saved ingredients,
  provider review and recovered pending targets by measurement type. Legacy
  conversions remain readable internally, with saved factors and range bounds
  preserved. Exact volume ratios do not establish nutrition density. Unknown
  sources remain original context and require matching or confirmation, never an
  extra unit option. Completed conversions use the existing metadata transaction.
  Payload-changing restored drafts renew retry identity while preserving meal IDs
  and expected revisions; unchanged retries retain their key. Read-only overviews,
  plan snapshots, groceries and Eaten history are unaffected.
  Unit-only saves omit grocery reconciliation when the ordered food identities,
  canonical quantities at database precision and yield are unchanged. Existing
  recipe ownership/version checks still apply; the unused grocery version is
  omitted with its payload, leaving grocery rows and revisions intact.
  `refreshSnapshot({ silent: true })` suppresses refresh toasts for missing
  predefined cooking metadata while retaining typed failure feedback. Account
  identity guards prevent a completed read from replacing another account's
  snapshot. Recipe opening also ignores superseded/cancelled reads, and never
  infers personal original units from a name.
  Recipe saves check reference, total-time, and complexity columns before calling the RPC, so an
  older backend cannot silently drop authored details or pending ingredients.
  Whole-recipe time maps to nullable `meals.total_time_minutes`: nonnegative
  integers from 0 through 2147483647, independent of profile cooking preferences.
  The authorized saved-meal wrapper validates and writes time in the existing
  transaction. Omitted legacy payload fields preserve stored time; authored
  saves serialize a blank field as explicit null to clear it. Snapshot mapping
  preserves zero, duplication copies the domain field, and the existing row-based
  account export includes the column. Recoverable drafts retain time as text,
  including invalid input, and older drafts default to the saved time or blank.
  Account deletion removes owned nutrition, planned/grocery, and recipe ingredient
  references before the auth cascade deletes private foods, preserving restricted
  foreign keys without leaving account cleanup dependent on cascade ordering.
  Recipe covers map to nullable `meals.image`: `{ kind: "url", url }` or
  `{ kind: "upload", path }`. Explicit null clears the cover; omission preserves
  an older meal's image. The authenticated RPC validates ownership of an upload
  registration and object presence in the same recipe transaction. Its stable
  private path, rather than a signed URL, is persisted and exported.
  `/api/recipe-images` verifies the authenticated user and upload origin, bounds
  request size, decodes still JPEG/PNG/WebP with Sharp, strips metadata and
  re-encodes to at most 1600px WebP. A checksum and client upload UUID make retry
  registration stable; storage upload never overwrites an attached object.
  Recipe image presets reuse the existing optional `RecipeImage` union. Lunch is
  null/default; breakfast-egg-salad, snack-sandwich and dinner-curry-omelette are
  registered static asset IDs alongside the two existing catalog covers. A shared
  registry supplies parser validation and rendering. Read snapshots, weekly data,
  account export and recoverable recipe drafts retain the existing JSON contract.
  The forward migration extends only meals_image_shape and the existing private
  image validation handler; no new public RPC or client write grant is introduced.
  The preset gallery is retired; existing IDs remain valid. Image-only edits retain
  the existing grocery-basis check, preserving quantities, checked items, revisions,
  plans, supplied macros and Eaten history. Older IDs and null remain compatible.
  Recipe meal assignments use `meals.meal_slots` and typed `Meal.mealSlots` in
  authoring, personal overrides, snapshots, weekly reads, export and drafts.
  A private validator rejects unsupported or duplicate slots; explicit authoring
  requires at least one, while omitted fields from older clients preserve saved
  assignments. Original system recipes default to Lunch/Dinner. Personal legacy
  rows remain excluded from generation until assigned. A targeted data-only
  migration assigns the three user-reviewed legacy records by exact ID, owner,
  revision and recipe/ingredient equality checks. Unexpected edits abort the
  correction; already-applied assignments are a no-op. No general name classifier
  is introduced. Whole yields are constrained
  to 1–10,000; the forward migration rounds fractional definitions up, rescales
  supplied per-serving nutrition by old/new yield and advances revisions without
  rewriting whole-recipe ingredients, plans or historical nutrition.

  `weeklyMealGeneration` owns seeded allocation. Capacitated augmenting paths
  maximize recipe/slot matching; a bounded 28-slot branch-and-bound search adds
  daily carbohydrate capacity when required. Domain eligibility reuses planner
  rules. Typed exclusion codes retain domain eligibility independently of card
  presentation. Cards end at planning counters; exclusion explanations belong
  to the unused-preview results, not card content or checkbox descriptions. Cards
  and Select all may select all displayed recipes; the allocator and server
  still enforce the same capacity and restrictions. Generation drafts retain their seed, exact preview, selected revisions,
  basis and idempotency key under an account/week key. Zero version tokens mean
  no plan/list existed and remain valid in draft envelopes. Changed source data
  requires renewed review and a new intent; unchanged failed-save retries retain
  their key.

  Chicken meal-prep catalog additions share reviewed JSON definitions between
  typed constants and the forward SQL migration. Nine distinct USDA food records
  retain their FDC IDs and release/review provenance; Foundation bean values use
  Atwater Specific Factors and the existing two-decimal catalog representation,
  with original precision in the checked-in source evidence. Existing foods and
  recipes are never overwritten. The two new recipes calculate nutrition from
  ingredients, keeping quoted recipe macros only in nutrition notes. Registered
  covers extend the existing asset constraint and private authoring allowlist.
  Client and authoritative generation checks include the new raw chicken identity
  and unmeasured allergen names; unknown garnish amounts stay outside totals and
  grocery quantities. Existing time/budget classes and serving limits still apply.

  Context's typed `generateNutritionWeek` calls the repository and the authorized
  `generate_nutrition_week` RPC. The private writer locks the profile, selected
  week and recipes; validates profile/plan/grocery/recipe versions, ownership,
  eligibility, occupied slots, one-serving assignments and shared weekly yield;
  and rejects changes to existing rows. Existing plan-edit and grocery merge
  handlers perform atomic additions with authoritative nutrition. An empty week
  is created inside the same transaction. Explicit grants expose only the public
  wrapper; direct writes and private execution remain denied. Successful saves
  refresh the affected week while the main current-week snapshot stays independent.
  Recipe authoring checks the revision of its submitted grocery week, so a future
  generated grocery list cannot invalidate an otherwise current recipe editor.

  The private `recipe-covers` bucket uses authorized registration/read/removal
  helpers and Storage RLS. GET resolves an owner-scoped one-hour signed URL;
  the cover refreshes it after 45 minutes or an explicit retry. External HTTPS
  covers load directly without referrer information, avoiding a server URL proxy.
  Unreferenced registrations older than eight days are claimed under the same
  per-owner transaction lock as attachment, then removed through Storage API
  during subsequent uploads. Referenced covers, including archived recipes,
  cannot be expired. Client account-cleanup claims are prohibited.
  An auth deletion trigger atomically queues paths in private deletion jobs,
  releases this bucket's Storage ownership, and lets the existing account
  cascade commit. A failed deletion rolls back both queue and ownership changes.
  The server-only `recipe-image-cleanup` Edge Function drains up to 100 leased
  jobs per invocation via Storage API; failures retain jobs for retry after a
  ten-minute lease. No SQL deletion of Storage metadata is permitted. Its
  service-role authorization and a recurring server invocation must be configured
  and verified before uploaded covers are enabled in production.
  Recipe-image migration/type regeneration and local pgTAP/Storage checks are
  release gates. Older backends reject image saves
  with draft-preserving guidance rather than dropping the image field silently.
- Progress/history surfaces use bounded repository read models when available;
  the initial focused history query is limited to 366 days and 50/100-row
  cursors, while complete export remains a separate authoritative path.

Recipe cards use a focused `RecipeCardReadModel` instead of loading historical
usage into `AppSnapshot`. Context delegates `loadRecipeCardMetadata` and
`setRecipeFavorite` to typed repository methods. `get_recipe_card_metadata`
validates authenticated ownership and the requested local date, aggregates
`logged_meals` groups over the inclusive 30-day window, and ranks at most five
active recipes by count, latest date, then stable app ID. Counts exclude planned
prescriptions and use one grouped row independent of ingredients/servings.

Predefined recipe replacement uses a forward catalog-data migration. Retiring
the eight old system recipes preserves their rows and ingredient/food identities;
neither existing prescriptions nor saved nutrition are rewritten. The compact
snapshot includes a retired recipe only when the current plan references it;
Saved meals, selection controls and future generation exclude archived entries.
New ingredient identities preserve older source values. Creamy Lemon Chicken
uses six reviewed USDA SR Legacy ingredient records; Korean Beef Bowl adds ten
and reuses the reviewed honey identity. Household/garnish weights are explicit
assumptions. Bundled generated covers use `RecipeImage` kind `asset` with a
registered ID, resolved to a same-origin public asset. Client parsing, the image
constraint and authorized save transaction all accept only registered IDs;
arbitrary relative paths remain rejected. Personal catalog edits retain that cover
until changed/reset through existing image controls.

`recipe_catalog_preferences` owns per-account catalog hiding, its concurrency
revision, and an optional personal replacement identity. Owner-only RLS permits
reads; direct writes and private helper execution are revoked. Authorized recipe
saving atomically creates a new owned recipe and hides the catalog original.
Archival stores only the caller's preference. Both paths check catalog and
preference versions, serialize the user/recipe pair, and replay claimed intents.
Snapshot mapping projects preferences without mutating catalog rows and retains
hidden references needed by the current plan or recoverable editor. Card metadata
excludes hidden originals. Export includes preferences; auth-user cascades delete
them. The meal duplication editor workflow has been removed; previously created
copies remain ordinary saved recipes with their existing identities and history.

Nullable `meals.provided_nutrition` stores validated per-serving calories,
protein, carbohydrates and fat as explicit provided values. `mealNutrition`
prioritizes these values over ingredient estimates. Editor drafts preserve the
manual values; authoring saves distinguish omission from explicit null. Provided
recipe logging saves one labeled recipe portion through the existing grouped
logging boundary, using stored macros on the server and the existing piece-based
food unit. Actual servings scale the stored values; source, recipe revision and
reference identify their provenance. Claims replay before mutable recipe metadata
is consulted. Ingredients/groceries and historical logs retain their own values.
Planned logging claims the original intent separately from the grouped logger's
normalized ingredient payload, completes only after the plan link is stored, and
replays completed requests before checking newer plan versions. Matching linked
claims from older releases remain replayable. A changed request with a reused
key is rejected; failed requests leave neither intake nor a completed claim.
Unverified provided nutrition is ineligible for strict carbohydrate-limited plans.

`recipe_favorites` has a unique user/meal pair, desired boolean state, revision,
and timestamp. Retained false rows preserve concurrency versions after removal.
RLS permits only owner reads; explicit grants deny direct writes. The public
`set_recipe_favorite` wrapper delegates to a private authorized transaction,
validates ownership/catalog eligibility, claims a stable mutation key, locks the
user/recipe pair, compares the expected favorite revision, and returns the
authoritative read model. Retried keys replay without another revision. Favorites
do not mutate recipe revisions, plans, groceries, or historical nutrition.
Background metadata reads are deferred during a favorite write and cannot
suppress its success/error. Confirmed state updates both displays; failures retain
the prior state and retry identity until a deliberate refresh/retry. No offline
write queue is introduced. Account export includes favorites and deletion
removes them through the existing auth cascade.

`RecipeComplexity` is `easy | medium | hard`; the constrained, non-null meals
column defaults to medium. A forward migration backfills only null values,
including archived recipes, using existing revision/timestamp triggers. A private
security-invoker trigger normalizes legacy null inserts to medium and null updates
to the prior configured value. Supported choices, ownership/RLS, explicit grants,
RPC validation and idempotency remain unchanged. Authoring requires a supported
value in the client and RPC. Optional `Meal.complexity` remains compatible with old
caches. Create/Edit drafts default missing or blank values to Medium, preserve
supported selections and reject unsupported values; the default alone does not
make a blank new draft recoverable. Duplicate paths and props are removed;
obsolete duplicate draft keys are not reused and retain their seven-day expiry. Account
export includes the meals column. Forward migrations preserve older wrappers,
recipe revisions, planned values, and logged nutrition snapshots. Shared-database
deployment remains separately authorized after migration comparison and dry run.

## Repository Boundary and Supabase Authority

### MVP-3 mutation and read contracts

The compact `nutritionWeekTargets` read model retains at most seven distinct
effective target versions needed by the current Nutrition week selector. Home
and Nutrition select by local date and then version; future-effective targets
do not replace earlier estimates. Full target history remains in Postgres and
account export rather than being copied into the application snapshot.

Typed Context intents call `save_daily_steps`, `delete_daily_steps`,
`set_celebrations`, `save_custom_workout`, `start_custom_workout`, and
`save_custom_workout_session`. Public wrappers delegate to private implementations
with controlled search paths, ownership from `auth.uid()`, validation, row/advisory
locks, natural uniqueness, and idempotency receipts. Client table writes remain
revoked. Step revisions remain monotonic across deletion/recreation so older
drafts cannot overwrite a replacement entry. Server errors carry stable codes
in sanitized JSON details while preserving readable messages.

Program selection uses the authorized profile/plan bundle intent. Profiles own
the choice; each workout plan and started session retain its program snapshot.
Carb-limited meal plans snapshot their dietary restrictions, allergies, and total
carb limit. Deferred constraints recalculate every resolved day's carbohydrates
from authoritative ingredients and serving quantities and reject unsafe edits.
Historical plans and nutrition logs retain their original assumptions. USDA
catalog additions have new IDs and recorded FDC/source versions.

The custom-workout view is `security_invoker` and respects underlying owner RLS.
The main snapshot loads up to 100 current routines and 100 recent custom
sessions, daily steps for the past year, and referenced historical routine
versions. Full version/session history remains available through account export.
Custom history is shown on its dedicated route. Independent reads run together;
derived energy ranges and milestone labels are recomputed from saved facts.

Offline mutations fail immediately, retain drafts, and expose explicit retry;
they are never silently queued. Unchanged retries reuse the intent's idempotency
key. Changed drafts create a new intent, and stale edits require deliberate
reapplication to refreshed state.

The daily-step target contract is a nullable integer `profiles.daily_step_target`
mapped to optional `UserProfile.dailyStepTarget`. It is a user preference outside
plan-generation inputs, with no default, backfill, or historical target versions.
The `setDailyStepTarget` intent carries a nullable target, expected
profile revision, and idempotency key; `set_daily_step_target` returns a
refreshed snapshot with the existing `profile-updated` event. The RPC
validates 1–200,000 or null, resolves ownership from `auth.uid()`, claims the
intent, locks the profile row, checks its revision, and updates only this preference.
Execution is authenticated-only and direct table writes remain denied.
Onboarding includes the target in its atomic profile transaction. Other profile
persistence paths preserve omitted fields and clear only explicit null.
The existing profile-row account export includes the new column.

Local rollout evidence (2026-10-05): Docker virtualization is available. All 46
baseline migration versions matched the linked history, and the pre-change dry
run was up to date. Local/linked catalog comparisons matched all 1,082 objects
(columns, constraints, indexes, policies, relations, triggers, and functions,
including privileges and controlled search paths). Function bodies matched after
normalizing CRLF to LF; no semantic schema differences or history repair were
needed. Forward migration `20261005040646_daily_step_target.sql` applies on a
clean local reset. Database lint and all 529 pgTAP assertions passed, and database
types were regenerated from that local schema. Repository tests additionally
verify simultaneous target conflicts, duplicate retries, atomic onboarding,
omitted-field preservation during plan-affecting edits, and account export.
The client checks column availability before target persistence and onboarding
with a target to retain drafts on an older backend. Linked pushes require explicit
authorization; database rollout precedes the client.
After explicit owner authorization, the linked rollout on 2026-10-05 applied only
`20261005040646_daily_step_target.sql`, with no seeds or role changes. All 47
local/linked migration versions now match and the final linked dry run is up to
date. The deployed catalog matches all 1,088 objects in the tested local schema,
including function bodies, privileges, and controlled search paths. Linked type
generation confirms the new nullable profile field and RPC signatures. Deployed
checks confirm authenticated RPC execution, anonymous denial, and denied direct
profile writes. Existing account targets remain unset until their owners save one.
Security advisor review identified the expected authenticated SECURITY DEFINER
wrapper notice; the RPC retains caller ownership checks and an empty search path.
The pre-existing backend-only rate-limit table policy notice and disabled leaked
password protection setting remain outside this migration's scope.

Authenticated browser gates use a separate localhost port (3030 by default) and
dedicated `.next-browser-tests` output with development indicators disabled.
They refuse port 3000 and reuse no running server, so manual development and
hosted account data remain untouched. Activity inputs stay disabled until draft
recovery finishes, preventing a recovered draft from replacing newly typed input.

`npm run test:email:local` temporarily enables email confirmations in this
project's local stack, uses real Mailpit delivery, and restores the configuration
in `finally`. It uses only local test credentials, disables token-bearing browser
traces, and removes its disposable account. Hosted SMTP and the token-hash email
template must be verified separately before MVP-3 sign-off.

Every durable MVP feature uses the authenticated Supabase path:

1. **Client intent:** a typed Context action validates the shape needed by the screen and sends it to the repository.
2. **Supabase mutation:** the repository calls an authorized Supabase RPC or Edge Function, which validates ownership and domain rules before changing Postgres.
3. **Refreshed state:** the repository returns a typed outcome and refreshed read state; browser cache is updated only after the authoritative response.

For every new durable mutation:

- Add a typed intent to the appropriate Context action contract.
- Add a descriptive mutation ID for in-flight, retry, and error state.
- Validate IDs, ranges, units, date keys, state transitions, and payload shapes before persistence.
- Return a typed domain outcome and refreshed state.
- Update cache behavior deliberately.
- Preserve an idempotency strategy for session completion, nutrition save, plan generation, grocery regeneration, export, and deletion.
- Preserve the same idempotency and expected-version strategy for planned-meal
  edits, saved-meal saves, and recipe archive. Grocery merge logic must retain
  checked state, explicit quantity overrides, removed items, and custom items.
- Add repository and RPC parity tests for the same input sequence when more than one implementation exists.
- Define loading, error, offline, retry, and partial-completion behavior.

Notification preference updates are a profile-owned authorized mutation. The
preference is persisted but has no reminder-delivery side effect in MVP-1.
`export_account_data` is the only authoritative export read; the client treats
its response as the typed `AccountExport` contract and packages deterministic
CSV files plus the original JSON into a ZIP with `fflate`.
The contract includes user-owned food records (including USDA FDC ID, data
type, release/source version, provider revision, preparation basis, serving
options, and nutrition provenance) as `foods.csv`; shared starter catalog rows
are not copied into an account export.

The MVP must not silently discard a user input because Supabase or an optional
AI service is unavailable. Preserve the active draft, show the mutation as
unsaved, and provide retry behavior. Do not silently queue server mutations
without an explicit synchronization and conflict-resolution design.

## Durable Mutation Standard

A durable mutation must be:

- **Atomic:** related profile, target, plan, log, history, and grocery changes succeed or fail together in one authoritative transaction.
- **Authorized:** authenticated ownership is verified from `auth.uid()`, never from a trusted client user ID.
- **Validated:** units, serving quantities, exercise IDs, dates, ranges, and state transitions are checked at the mutation boundary.
- **Idempotent:** retries cannot duplicate workout sessions, nutrition entries, grocery items, exports, or deletes.
- **Concurrency-safe:** concurrent edits and regeneration cannot silently overwrite user corrections or completed history.
- **Observable:** return stable error codes and log only sanitized failure context.
- **Typed:** keep database contracts and client response contracts synchronized.

Use Postgres transactions or authorized RPCs for related authenticated writes.
Use IndexedDB transactions only for cache and draft-recovery updates. Prefer
natural unique constraints for once-only records where appropriate. Use a
client-generated idempotency key when the same valid intent can be submitted
more than once.

Mutation outcomes that drive UI feedback should expose semantic events, for
example:

```ts
type MutationOutcome = {
  snapshot: AppSnapshot;
  events: Array<
    | { type: "profile-updated" }
    | { type: "notification-preference-updated" }
    | { type: "target-updated"; targetId: string }
    | { type: "plan-generated"; planId: string }
    | { type: "plan-edited"; planId: string }
    | { type: "meal-saved"; mealId: string }
    | { type: "meal-archived"; mealId: string }
    | { type: "progression-decision-saved"; decisionId: string }
    | { type: "workout-override-removed"; planId: string }
    | { type: "workout-completed"; sessionId: string }
    | { type: "nutrition-entry-saved"; entryId: string }
    | { type: "weight-entry-added"; entryId: string }
    | { type: "grocery-list-updated"; listId: string }
  >;
};
```

The exact union should grow only as implemented behavior requires. Components
must not infer business events by comparing arbitrary snapshots.

### MVP-0 concurrency and draft contracts

- Mutable profile, saved-meal, nutrition-log, and grocery-list rows expose an
  integer `revision`. Immutable goal, target, workout-plan, and meal-plan
  snapshots continue to use their existing version numbers.
- Repository intents carry optional `ExpectedVersions`; the authenticated RPC
  preflight locks aggregates in the order idempotency, profile, goal/target,
  workout plan, meal plan, grocery list, then child record. Mismatches return a
  typed `stale_version` detail before domain rows are changed.
- The Context refreshes the authoritative snapshot after a stale result while
  keeping the user draft and retry intent. Reapplication is explicit and uses a
  new idempotency key; an unchanged transport retry reuses the original key.
- The M1.2 meal editor follows this protocol for plan and grocery versions;
  local two-client verification proves one stale writer is rejected and the
  retained edit succeeds only after an explicit refreshed-version reapply.
- `src/services/draftStore.ts` is the single versioned browser draft boundary.
  It uses IndexedDB when available, falls back to user-scoped localStorage,
  applies feature-specific lifetimes, reports storage failure without closing
  the active form, exposes account-scoped inspection, and clears drafts on
  sign-out or deletion.
- Grocery spending uses nullable `grocery_lists.total_amount_centavos` and a
  nullable carried-source week. The pure decimal parser uses integer arithmetic
  and accepts only nonnegative safe integer centavos, identically bounded in
  Postgres. Typed `setGroceryTotalAmount` calls the authenticated
  `set_grocery_total_amount` wrapper, resolves identity from `auth.uid()`, takes
  the account calendar lock before profile/list locks, and checks calendar and
  grocery revisions. It creates empty-week headers without generating items.
  The mutation uses idempotency receipts, refreshed reads and the existing
  grocery-list-updated event; direct client writes remain revoked. Mutable read
  payloads are excluded from this intent's retry identity. Snapshot/week mapping
  and raw account exports include the new header fields; missing cached fields
  read as unset. Regeneration/reconciliation never overwrite spending.
  `grocery-total:<week>` drafts retain the value, base revision, calendar revision
  and retry key. Stale reapplication requires an explicit refreshed review.
  Calendar regrouping captures amount/source metadata in the source grocery
  audit, clears inactive destination metadata, and transfers active source
  amounts once by their former start date, including zero. Explicit amount saves
  clear the carried review marker while transition records remain recoverable.
- Draft keys contain the authenticated user ID and feature/draft type. The
  legacy unscoped `calicoach:session:*` namespace is never bulk-cleared during
  another account's sign-out; only account-scoped keys and the known
  user-scoped onboarding compatibility key are removed.

Automated target calculations use policy version `calicoach-health-v1`. The
eligibility outcome (`eligible`, `unsupported`, or `not_answered`) and screening
version are stored without sensitive reasons. Unsupported screening outcomes and
raw estimates below the supported calorie floor do not create automated targets.

Onboarding gates its Review preview and final save on an explicit Review
acknowledgement. Recoverable onboarding drafts retain a
`reviewAcknowledgementVersion` matching the screening policy and the existing
eligibility outcome. Older drafts without this marker retain all inputs but
reset eligibility to `not_answered`; a previously saved profile does not precheck
the acknowledgement. This marker is draft-only and is not a new durable health
record. Unit-switch drafts also retain a measurement basis (display string,
unit system and exact metric value) so rounding cannot drift or invalidate
supported boundary measurements. Editing the measurement invalidates that basis.
Repositories and server mutations continue to receive only the existing profile
measurements, eligibility outcome and screening policy version.

## Supabase Security and Database Rules

Supabase is the MVP authority for authenticated identity and durable user data.
Apply these rules to every exposed user-data table and every server mutation:

- Treat migrations in `supabase/migrations/` as the schema source of truth. Avoid unreproducible dashboard-only changes.
- Enable RLS on every exposed user-data table.
- Combine `TO authenticated` with an ownership predicate such as `(select auth.uid()) = user_id`.
- Give update policies both `USING` and `WITH CHECK`; updates also require a usable select policy.
- Prefer `SECURITY INVOKER`.
- If `SECURITY DEFINER` is necessary, use an explicit empty or controlled `search_path`, resolve the caller with `auth.uid()`, fully qualify references, and expose only a deliberate authorized wrapper in a non-exposed private schema.
- Do not grant direct client writes that bypass validation for profile targets, plans, workout history, nutrition history, weight entries, grocery state, exports, or deletion workflows.
- Include explicit grants and revokes in every migration.
- Index ownership, date, status, and cursor predicates used by RLS or read models.
- Test cross-user denial, anonymous denial, invalid IDs, duplicate retries, concurrent edits, and direct-table-write denial.
- Regenerate `src/types/database.generated.ts` after schema changes.
- Keep AI and nutrition-provider credentials in server-side secret management only.
- USDA nutrition search is protected and on-demand rather than a bulk catalog
  import. `USDA_FDC_API_KEY` and `USDA_FDC_RELEASE` are Edge Function
  configuration, with the release label persisted as food provenance and the
  candidate revision formatted as `<dataType>:<fdcId>`.

Public authored exercise and nutrition catalog data may be readable without
ownership checks when it contains no user data. Custom foods, recipes, logs,
plans, profile data, and weight data remain owner-controlled.

## Supabase Migration Safety

The user has granted standing authorization for verified forward migrations to
the configured linked Supabase project after implementation. Do not request
per-deployment approval; complete the local verification, schema/history preflight,
preservation and security gates before proceeding. Before creating, repairing,
or pushing migrations:

1. Inspect `git status --short`, the migration list, and `supabase db push --dry-run`.
2. Compare local migrations with the linked schema, including columns, constraints, indexes, policies, grants, function bodies, and relevant data.
3. Prove the deployed baseline matches its migrations and any differences are exactly the verified pending changes. If that cannot be proven, stop and investigate. Do not use blind pulls, force flags, `--include-all`, or guessed repairs.
4. For proven equivalence, record the remote/local versions and evidence, repair history in an auditable order, and rerun the dry run.
5. Push only the verified pending set under the standing authorization, without another approval request. Exclude unrelated seeds, roles, Vault changes, and migrations.

Never edit, rename, delete, or reorder a migration that may already be applied.
Use a forward migration for corrections.

After a repair or push, verify matching local/remote history, an up-to-date dry
run, deployed RLS and RPC behavior, generated types, local reset behavior, and
the applicable database tests.

## Read Models and Snapshot Size

`loadNutritionWeek(weekOf)` uses authenticated security-invoker
`get_nutrition_week(date)` for one validated account-preferred local week. Its single
read includes the latest version for that week, saved planned rows, complete
seven-day logs and grouped meals, effective target versions, referenced recipes
(including permitted archives), ingredients/foods/serving options and matching
grocery state. Ownership is enforced through RLS and explicit execute grants.
It is separate from AppSnapshot's bounded recent history. The main snapshot's
meal plan and groceries select the current calendar week, not the most recently
edited historical week.

`useNutritionWeek` keys requests by account and week and ignores superseded
responses. Changing weeks hides prior data immediately; same-week refresh keeps
mounted review input while disabling edits. Read failures offer Retry and never
stand in for an empty week. `nutritionWeekSnapshot` scopes presentation and
mutation context without replacing global current-week state or making archived
references selectable. Context actions accept optional authoritative week context
for compatibility with existing callers, and historical corrections/deletions
carry the visible record's revision rather than requiring its presence among the
main snapshot's last 100 logs.

Nutrition's Planned and Eaten views share a stateless daily-summary presentation;
the existing calorie-budget utility accepts an optional planned mode, leaving
Eaten callers compatible. Planned completeness is checked per metric; incomplete
calories never produce an authoritative remaining budget. Corrections keep the
existing authorized update RPCs and do not create additional logs. Numeric input
steps must not introduce a minimum-based offset or round stored food quantities.

Week edits, additions and linked logging share an authenticated owner/week lock,
validate the selected plan and matching grocery revisions and preserve idempotent
operation receipts. An edit copies unchanged prescription rows exactly; explicit
content/portion changes alone use normalization. Stored plan dietary constraints
and target associations are inherited across versions. Only matching-week
groceries are reconciled, preserving identity, checked state and user overrides;
recipe ingredient quantities scale by planned servings divided by recipe yield.
No historical backfill or read-time durable writes occur. Public mutation entry
points remain compatible; private implementations are not directly executable
by clients. Migration rollout uses the standing authorization and still requires
the complete linked schema/history preflight and post-deployment verification.

The RPC smoke runner edits the latest owner/week plan with its authoritative
plan and grocery versions, and checks the latest prescription row after a skip.
Its recipe fixture includes authoring instructions, complexity and meal slots;
the result uses the distinct `save_recipe` operation. The runner continues to
verify original plan preservation, retry replay and two-account isolation.

Grocery reuses the focused weekly read model and stale-response protection.
Its selected-week context is passed through Context to existing grocery RPCs;
global current-week state is refreshed after a mutation rather than replaced by
the viewed week. Account/week keyed editor instances isolate draft recovery. Quantity drafts also
include item identity, base list/calendar revisions and a stable retry key. The
typed quantity action returns success; only confirmed saves clear drafts. Retry
payloads use list identity rather than mutable item content. Stale review captures
new revisions and a new key. Changed calendar grouping blocks the old draft.
Draft writes are serialized before save/cancel/delete to avoid resurrecting input.
Grocery payloads carry list identity, account week and expected list revision;
regeneration also carries the selected plan version. Private preflight scopes
these checks by week, and item updates/bumped parent revisions target one list,
because ingredient item IDs may repeat in separate weeks. Legacy item payloads
without list scope target only the latest list, never every matching item.
ID-only legacy custom-item payloads remain supported.

Explicit-week regeneration recomputes ingredient and standalone-food requirements
from the latest authoritative plan and canonical food serving bases. It retains
checked state, explicit quantities, custom items and removals, and reconciles
obsolete generated rows. Empty-week extra-item creation accepts revision zero
only for that explicit create path. These operations use existing authorized
public wrappers, idempotency receipts, locks and privileges; no new public RPC,
table or client write grant is introduced.

The main app snapshot should contain only the compact state required to render
the authenticated user's current profile, active targets, current plan, and
today's summary. It should not become an unbounded transport for every
historical record.

Use focused, typed, ownership-checked read models for:

- Statistics by an explicit date range
- Paginated workout and activity history
- Nutrition history and daily summaries
- Exercise and trusted-food catalog data
- Grocery lists and grocery regeneration results
- Account export

Use cursor pagination for growing timelines. Keep predicates index-friendly
and return only fields rendered by the consumer. Calculate averages and trends
with explicit completeness rules so missing or partial nutrition days are not
silently treated as zero intake.

## Cache, Persistence, and Offline Behavior

- Supabase Postgres is the authoritative store for MVP profile, plan, workout, nutrition, grocery, weight, and progress data.
- Use `@supabase/ssr` with secure, appropriately scoped cookies for web session
  material. Do not place refresh tokens or sensitive user data in arbitrary
  browser storage.
- Use IndexedDB for rebuildable read-through data, active drafts, and
  recoverable in-progress session state only. Use Cache Storage or a service
  worker only for public static assets and explicitly safe read models.
- Cached data must never be presented as a confirmed server mutation.
- Cache keys must include the authenticated user identity so data cannot cross accounts or sessions.
- Sign-out and account changes must clear or isolate cached state before another user is shown.
- Cache corruption or version mismatch must fail safely without silently deleting authoritative server data.
- Active workout and nutrition drafts must survive request failure long enough for the user to retry or discard them explicitly.
- If Supabase is unavailable, read the last known cache when safe, disable or label unsaved mutations, and preserve user input.
- AI failure must preserve the user's input and leave manual nutrition logging available.
- Local cache/schema migrations must be versioned, tested, and recoverable.
- A service worker must never replay, queue, or present a durable mutation as
  successful without a confirmed authoritative response. Background sync is
  not part of the MVP unless idempotency and conflict resolution are designed.
- Never precache or serve authenticated HTML, RSC payloads, Route Handler
  responses, Server Action responses, or session-refresh responses through a
  shared service-worker or CDN cache. Authenticated routes must opt out of ISR
  or use private/no-store response behavior as appropriate.
- Export must include the supported user entities, original units, dates, sources, assumptions, and confidence values.
- Delete-account workflows must remove server data through an authorized
  operation and clear all cached browser data for that account.

## Date, Timezone, and Clock Rules

- Store local calendar dates for daily nutrition logs, weight entries, and plan dates as `YYYY-MM-DD` keys.
- Store durable events, workout start/finish times, and edit timestamps as ISO timestamps.
- Use one consistent local or configured timezone when assigning daily logs and calculating daily totals.
- A timezone change must not rewrite historical date keys.
- Consolidate date-key, week-period, and trend-window calculations in shared pure utilities.
- Test DST changes, timezone changes, app background/resume, device clock drift, and actions that cross midnight.
- A workout session must retain its event timestamps and the plan/date context shown when it started.
- Do not mutate or erase durable history in a generic day-rollover action. Derive current summaries from stored facts and the current date.

## UI Events and Navigation

Transient notification presentation uses explicit ok, info, warn and error tones.
Failed operations and validation failures select error at the call site; warning
notices retain warn. Rendering never infers severity from message text. These
presentation tones do not change repository outcomes or durable events.

Use one application-level coordinator for transient semantic events such as:

- Plan generated or edited
- Workout completed
- Nutrition entry saved or corrected
- Target updated
- Weight entry added
- Grocery list updated after a plan, recipe, serving, or item edit
- Export completed
- Data deletion completed
- Post-completion navigation

The coordinator owns ordering and dismissal. Presentation components emit
semantic callbacks and do not import unrelated navigation or mutation logic.
Preserve browser focus when dialogs open or close. Recipe archive confirmation
is an explicit nested-dialog exception: both dialogs share one FloatingTree,
only the confirmation receives input, and its dismissal returns to the editor. Before executing a follow-up action, re-evaluate it against the latest
snapshot when another mutation may have changed its validity.

Saved-recipe authoring uses the shared presentation-only Floating UI `Modal`.
The route owns the selected recipe, visibility, and originating focus target;
`RecipeEditor` owns its draft, ingredient interactions, save intent and archive
confirmation. Optional archive callbacks delegate to the route's existing
archive action and retry coordinator; the editor never substitutes its unsaved
replacement ID for the saved source. Successful archive drains queued draft
writes before clearing the draft and closing both dialogs. Failure preserves
inputs, tab and scroll, and retry preserves the original operation identity.
Closing the modal leaves the editor mounted to preserve in-memory drafts in
addition to the existing recoverable browser draft. Successful saves clear that
draft before closing and releasing the editor. No modal state enters domain
snapshots, repository payloads, or database contracts. Floating UI owns focus
trapping, outside-element inertness, scroll locking, and return focus. A local
floating tree includes portaled non-modal help so child dismissal does not also
close the recipe. The modal header/footer remain visible around a scrolling
body; save failures and stale-version recovery remain inside the foreground
editor, and authoritative saving blocks dismissal.
Food pickers share the pure typed `searchFoods` utility, whose result includes
the food reference and presentation match category. It normalizes query text
without changing stored names, ranks bounded suggestions, and has no persistence
or provider effects. Fuzzy suggestions are never used for automatic AI matching.
Recipe servings controls and empty-field method prefilling use pure editor
utilities; their updates use the existing draft queue and calculation path.

The initial App Router navigation model is onboarding followed by the product
areas defined in `FEATURES.md`: Home, Workouts, Nutrition, Grocery, Progress,
and Settings. Keep navigation compact, provide usable keyboard and touch
targets, and ensure the workout logger remains usable with one hand and minimal
screen reading.

## AI and External Integrations

- Provider secrets belong in Supabase Edge Functions or another server-side
  secret manager, never in `NEXT_PUBLIC_*`.
- The Next.js browser client must call a protected application endpoint, not an
  AI or nutrition provider directly.
- The MVP-1 nutrition endpoints send only the minimum reviewed context to
  DeepSeek `deepseek-flash` after explicit user actions. Extraction returns
  schema-validated candidates, preparation, hidden-ingredient uncertainty, and
  questions. The separate estimate endpoint returns a low/base/high range only
  for explicitly selected unresolved items.
- Trusted nutrition records and deterministic application code own calculation;
  AI estimates are optional, low-confidence, visibly approximate, and cannot be
  promoted to trusted catalog provenance.
- The endpoint must return matches, assumptions, serving sizes, and confidence in a form the user can review and correct.
- AI output must remain a draft until the user confirms it through the separate
  `save_reviewed_meal` mutation, which creates the reusable recipe, grouped
  parent, and ordered historical child snapshots atomically.
- Saved-recipe logging accepts 1–100 measured ingredients, matching recipe
  authoring, while AI-assisted reviews retain their 1–10 ingredient bound.
  Client and RPC validation distinguish missing ingredients from excessive
  counts. Each ingredient keeps its own authorized nutrition snapshot; recipes
  are never collapsed into fabricated nutrition to bypass the bound.
- Restaurant meals, sauces, cooking oils, and mixed dishes must remain visibly uncertain and must not display false precision.
- Do not send complete profiles, full histories, credentials, or unrelated user data to the model. Send only the minimum context required for the requested extraction.
- Define request timeouts, rate limits, sanitized error logging, provider failure behavior, and data retention before enabling the integration.
- Photo assistance uses nutrition-photo-parse, gated by server-only NUTRITION_PHOTO_ENABLED, and a client entry gated by NEXT_PUBLIC_NUTRITION_PHOTO_ENABLED; both default off. Explicit auth.getUser validation precedes payload processing and the existing atomic ai_text quota is shared with text extraction. DeepSeek deepseek-flash receives only an inline normalized JPEG and optional note, without a Files API upload.
- The shared strict photo contract bounds candidate counts, strings and ordered portion ranges, permits unknown amounts, and rejects nutrition fields. Request bytes, JPEG signature/frame dimensions and decoded byte size are checked before provider calls. Provider calls time out after 25 seconds; client analysis after 35 seconds. Responses use Cache-Control: no-store; errors omit provider payloads. This endpoint creates candidates only.
- Photo candidates feed the shared guided review. Composite foods use a single suggested portion to avoid counting visible ingredients both separately and as part of the dish. Photo matching requires exact food words or their recognized plural forms before using a catalog record. Pure utilities calculate macro ranges from catalog data and supported conversions. Gram amounts use the food's gram basis directly. Unknown units remain unresolved. Photo-derived portions use the existing low-confidence `ai_estimate` food/range contract, retaining source record/version in assumptions and recipe nutrition notes. Reviewed photo planning uses the existing advisory RPC contract. Stable recipe, food, planned identities and retry keys are retained before mutation. No database schema or image bucket is added.
- Photos remain capture-local memory, excluded from drafts, snapshots and logs. Camera tracks stop after capture, dismissal, backgrounding and unmount; generation counters reject late permission/analysis results. Only structured review data is recoverable. Provider disclosure, physical-device HTTPS checks and weighed-meal evaluation remain launch gates. Text/manual entry does not depend on photo availability.
- To run the photo browser suite on Windows PowerShell, set `$env:CALI_PHOTO_BROWSER_TEST='1'` and run `node scripts/run-local-supabase-test.mjs browser meal-photo` with local Supabase running. Optionally set `CALI_PHOTO_TEST_IMAGE` to an absolute local image path to use that upload instead of the generated fixture. The suite builds on the isolated test port with the photo entry enabled, mocks image analysis and food matching, and verifies saves against local Postgres. Results use fixture nutrition values. The usual development server and the server-side photo switch keep their configured behavior.
- On November 23, 2026, `nutrition-photo-parse` version 1 was deployed to the linked project with its photo switch unset. An unauthenticated POST returned `401 not_authenticated` from the handler. Deployment prepares the endpoint for release verification. It does not authorize image processing until explicitly enabled.
- Manual nutrition input must remain available as a recoverable draft when offline or when the AI/provider is unavailable; saving it requires a confirmed server mutation.

## Styling and Design System

- Use Tailwind CSS utility classes and shared CSS variables for normal styling.
- Keep shared colors, spacing, radii, typography, and effects in the web design
  tokens used by `src/app/globals.css` and shared component styles.
- Avoid scattered duplicate hex values and arbitrary dimensions.
- Keep narrow layouts compact, scannable, and touch-friendly while allowing
  desktop layouts to use the available space intentionally.
- Make workout controls prominent and usable during exercise without excessive
  reading or navigation.
- Use stable dimensions for timers, status labels, tab items, charts, and
  changing numeric values.
- Use semantic HTML, responsive containers, and browser scrolling instead of
  framework-specific scroll containers or safe-area components.

## Accessibility and Motion

Contextual help is presentation-only client state owned by the shared
`HelpPopover` component. Floating UI React owns collision-aware positioning,
hover/focus interactions, dismissal, portals, and non-modal focus management.
An in-page help-open event closes other open panels without adding domain state,
storage, repository calls, or a global state library. Stable IDs associate the
44px trigger with a named dialog and its expanded state. Preview opening leaves
focus unchanged; explicit activation pins and focuses help. Dismissal prevents
immediate reopening and restores focus only when appropriate. Help controls must
remain outside form labels and other interactive controls. Essential warnings,
consent, uncertainty, operational errors, and recovery actions remain visible.

- Every interactive icon has an accessibility role, concise label, disabled state, and at least a 44x44 effective touch target.
- Meaningful images have accessible descriptions; decorative images are hidden from accessibility.
- Status is never communicated with color alone.
- Charts include textual summaries and accessible values.
- Numeric timers and counters use tabular numerals.
- CSS and Web Animations effects should prefer `transform` and `opacity` over
  layout properties.
- Ambient, repeated, entering, and confirmation animations respect the system reduced-motion preference.
- Loading, empty, error, offline, permission-denied, and retry states are required feature states.

## Art, Audio, and Assets

- Keep reusable web assets in `public/` or register their metadata in
  `src/constants/` when they need typed application configuration.
- Use standard web asset URLs or imports; do not repeat native `require()` calls
  across routes.
- Use audio, vibration, and notification APIs only as optional progressive
  enhancements; they must not be required for workout or logging completion.
- Defer non-critical charts, catalog, illustration, audio, and animation assets until their surface mounts.
- Asset optimization must preserve the intended visual style and be measured against a recorded bundle baseline.

## Shared loading runtime

LoadingIndicator owns presentation only: required label, auto/compact mode and
optional compact fallback. ResizeObserver applies the 240px content-width rule;
IntersectionObserver and document visibility suspend hidden animation. A single
lazy import in lottieRuntime initializes @lottiefiles/dotlottie-web; reusable
LottieArtwork owns and cleans up each player for pan and completion artwork. Canvas is decorative; one polite atomic status
announces text. An SSR-safe reduced-motion subscription replaces playback with
the static poster, and failures never block application requests.

The supplied assets/pan loading.lottie remains the authored source. Development
and builds copy it, the checked-in poster and the pinned runtime's WASM into
public/animations. The poster regeneration script renders pan frame 31 or
check-done frame 179 locally. The named pan/check animations, their posters and
shared WASM bypass authenticated route interception;
no CDN requests, runtime recoloring, backend or persistence contracts are added.
The runtime fetches local WASM and animation bytes with handled failures before
constructing players; a single page-scoped WASM blob prevents player fetch errors
and aborted requests from producing console errors during ordinary dismissal.

GenerationSummary opts into Modal's content title placement; the single h2 still
labels the dialog while appearing centered above the checkmark. Existing callers
keep header titles. GenerationSuccessAnimation uses the same local runtime and
player lifecycle as loading, with loop disabled, completed-frame retention,
visibility suspension and reduced-motion/failure posters. Close/Done never await
animation completion. The summary omits personalReview warning lists without
changing stored snapshots, response contracts or acknowledgment mutations.

Completion-summary verification on 2026-11-05 passed 784 local tests across 111
files and desktop/mobile generation acceptance. Checks cover the single content
heading, checkmark/generator ordering, one-shot completion, visibility resume
without replay, reduced-motion and asset-failure posters, immediate dismissal,
warning omission, saved counts and cooking overview. The pan-loader regression
and signed-out named-asset checks also passed. Summary layouts were exercised at
320/409/438/1440px with 200% text; the final 1.5x checkmark uses an 88px-high area
and the same geometry for animated and static presentation.

Cooking-group reads expose initial loading separately from same-key refresh
pending. Retry requests are guarded against duplicate activation. Generation
preview pending includes valid stale inputs during debounce, active requests and
explicit source refreshes; request cleanup ignores superseded responses. Failed
source refreshes retain retry guidance instead of automatically restarting a
preview. Presentation-only person/date state never participates in request keys.

Loading verification on 2026-11-04 passed 779 local tests across 109 files,
ESLint and the production build. Focused desktop/mobile browser checks cover
animated pixels, the 239/240px boundary, offscreen/document visibility, reduced
motion, animation/WASM failure, delayed connection/retry and draft reads, stale
preview/cooking rows, and 320/409/1440px layouts with 200% text. Personal and
connected review/save flows and signed-out static-asset access were verified;
the public-asset exception does not expose protected routes or unnamed files.


## TypeScript, Naming, and Comments

- TypeScript remains strict; avoid `any`.
- Shared domain contracts belong in `src/types/`.
- Use `import type` for type-only imports.
- Use PascalCase for React components, camelCase for values/functions, and descriptive union IDs.
- Use `.tsx` only for files containing JSX and `.ts` for TypeScript logic.
- Keep components focused and avoid unnecessary view wrappers.
- Extract shared behavior when it is reused or owns a meaningful independent responsibility.
- Prefer small pure helpers and readable names.

Comments are required for non-obvious invariants and platform constraints,
including:

- Plan versioning and planned-versus-actual history
- Idempotency and retry assumptions
- Nutrition serving and raw/cooked unit assumptions
- Timezone and local-date boundaries
- RLS or `SECURITY DEFINER` assumptions
- Browser cache, cookie, and local-storage behavior
- AI confirmation and privacy constraints
- Animation cancellation or reduced-motion behavior

Comments should explain why the constraint exists and what would break if it
were removed. Do not restate self-explanatory code.

## Next.js Dependency Rules

- Keep `next`, `react`, and `react-dom` on a version-compatible release set.
- Use `@supabase/ssr` for request-aware server/browser clients and follow the
  selected Next.js release's App Router authentication conventions.
- Use Tailwind CSS and its compatible PostCSS integration; do not reintroduce a
  native styling transform.
- Use `@serwist/next` with `serwist` only when the PWA service-worker
  requirement is actually implemented. Next.js manifest support alone does not
  require Serwist.
- Keep browser-only APIs out of Server Components and server-only secrets out
  of Client Components.
- Prefer the package manager's normal install/update workflow and preserve the
  lockfile once a project manifest exists.
- Do not use `--force` or `--legacy-peer-deps` as a routine peer-dependency fix.
- Re-test both `next dev` and a production `next build` after dependency or
  configuration changes.

## Environment and Secret Management

- The MVP requires the client-safe Supabase URL and publishable key configuration to authenticate and access authorized services.
- Local development uses `.env.local`; commit only `.env.example`.
- The canonical client variables are `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Only publishable/client-safe values may use `NEXT_PUBLIC_*`.
- Store AI-provider, nutrition-provider, service-role, database, OAuth, push,
  and webhook secrets in Supabase Edge Functions or another server-side secret
  manager.
- Maintain separate development, staging, and production backend configuration before public launch.
- Keep OAuth redirect allow-lists explicit for the supported authentication environments.
- Deploy backward-compatible server changes before clients that require them.
- Do not log meal text, allergy details, health metrics, access tokens, or other sensitive user data unnecessarily.

## Verification Strategy

Use the narrowest relevant verification and expand it with risk:

The Next.js package scripts are available in `package.json`. Supabase-specific
checks apply when migrations and the local database workflow are added.

### Every code change

1. Run `npm run typecheck`.
2. Exercise the affected route at narrow mobile and desktop browser viewports.
3. Verify loading, error, disabled, empty, offline, and retry states where applicable.
4. Confirm text and controls do not overlap at larger font sizes.
5. Confirm keyboard navigation, focus behavior, responsive controls, and one-handed use remain usable.
6. Confirm accessibility roles, labels, touch targets, and reduced-motion behavior.

### Profile, goals, and health calculations

1. Verify metric and imperial input/output conversions.
2. Verify supported input boundaries and invalid values.
3. Verify calculation assumptions, target versions, and estimate/disclaimer copy.
4. Verify aggressive-target and unsupported-population handling.
5. Verify edits recalculate future targets without rewriting historical summaries.

### Plan generation and progression

1. Verify new-user state and deterministic output for the same inputs.
2. Verify equipment, training days, experience, and duration constraints.
3. Verify warm-up, rest, cooldown, regressions, progressions, and recovery boundaries.
4. Verify progression and regression thresholds using recorded RPE or difficulty.
5. Verify user overrides and substitutions survive regeneration.
6. Verify plan edits do not change completed history.

### Workout logging

1. Verify start, pause, resume, finish, skip, modification, substitution, and note flows.
2. Verify planned and actual values remain separate.
3. Verify duplicate completion and interrupted-session behavior.
4. Verify actual reps, holds, durations, load, and RPE are validated and retained.

### Nutrition, recipes, grocery, and AI

1. Verify manual food, custom food, saved meal, recipe, serving, correction, deletion, and duplicate-entry behavior.
2. Verify raw/cooked or other serving assumptions are visible and consistently calculated.
3. Verify estimated and user-provided values remain distinguishable.
4. Verify daily totals use the correct local date and do not treat missing data as zero.
5. Verify AI output is schema-validated, matched to trusted records, uncertain when appropriate, and confirmed before saving.
6. Verify AI/provider failure leaves manual logging available and does not lose user input.
7. Verify grocery regeneration preserves explicit edits and checked-state behavior according to the documented policy.

### Local persistence and account/data controls

1. Verify authenticated data survives browser restart and safe cache/schema migrations.
2. Verify reset-plan retains history.
3. Verify export contains the supported entities, original units, dates, sources, assumptions, and confidence values.
4. Verify account deletion removes server data through the authorized workflow and clears cached browser data.
5. Verify cache corruption, storage failure, network failure, and insufficient-permission states fail safely without silent data loss.

### Supabase changes

1. Reset/apply migrations locally.
2. Run database lint and pgTAP/RLS tests.
3. Verify cross-user and anonymous denial.
4. Regenerate database types.
5. Run TypeScript verification against generated contracts.
6. Review grants/revokes, RLS, indexes, idempotency, and migration ordering.

### Dependency or web-platform changes

1. Run `npm install` or the repository's package-manager equivalent and review the lockfile.
2. Run `npm run typecheck`, lint, and the relevant unit/component tests.
3. Run a production `next build`.
4. Verify the affected route in narrow and wide browser viewports.
5. If PWA behavior changed, verify the manifest, HTTPS/service-worker behavior,
   installability, cache invalidation, and failure behavior in a production-like
   browser session.

## Definition of Done

A feature is complete only when all applicable conditions are met:

1. Product behavior, edge cases, safety copy, uncertainty, and interaction copy are documented.
2. Supabase is the authoritative MVP path; network failures preserve drafts and never misrepresent unsaved mutations.
3. Durable mutations are atomic, authorized, validated, concurrency-safe, and retry-safe.
4. Plan versions and historical logs preserve what was prescribed and what actually happened.
5. Cache and offline behavior are explicit and never misrepresent unsynchronized data.
6. Shared behavior is implemented through focused components, utilities, repositories, and services.
7. Accessibility, reduced motion, large text, keyboard input, responsive behavior, and narrow-screen overflow are verified.
8. Pure calculations, repositories, critical component states, and the primary user flow have appropriate tests.
9. TypeScript, Next.js build checks, Supabase tests, and browser checks pass as applicable.
10. `FEATURES.md`, `ARCHITECTURE.md`, `DESIGN.md`, and `AGENTS.md` remain consistent with implemented behavior.

## Documentation Ownership

- This file owns stable client architecture, state/data ownership, security, persistence, testing, and delivery standards.
- [`FEATURES.md`](./FEATURES.md) owns product goals, feature scope, UX behavior, navigation, data-model expectations, and MVP acceptance criteria.
- [`DESIGN.md`](./DESIGN.md) owns current visual/design decisions, design tokens, UX patterns, responsive/navigation model, and auth-first setup.
- [`AGENTS.md`](./AGENTS.md) owns mandatory agent workflow, task routing, product guardrails, engineering guardrails, and verification requirements.
- Source code, tests, migrations, generated types, and deployed configuration remain the final truth for current implementation behavior.


## Account calendar transitions

`UserProfile.weekStartsOn` is a validated `Weekday` (Sunday=0 through Saturday=6).
`profiles.week_starts_on` defaults to Sunday; `calendar_revision` changes only
when week boundaries change. Date utilities accept the preference and operate on
local date keys. Profile mapping, exports, current-week reads, focused week reads,
and calendar consumers use the same boundary. Omitted fields on unrelated profile
edits retain the saved preference. A dedicated typed Context/repository intent
calls `set_week_start` with an optimistic profile revision and retry key.

`private.regroup_calendar` captures source plans and groceries in owner-readable
`calendar_transitions`, deactivates the old grouping with `calendar_active`, then
creates new plan snapshots by unchanged meal date. A guarded transition reference
allows exact copies of stored historical prescription values without applying
new catalog or dietary calculations to those copies. Normal future plan edits
continue through the original validation. Inactive snapshots remain available to
account export. Grocery generation uses the same recipe-yield and grams/pieces
basis as the client. Carried manual state has `carried_from_week`; destination
lists require review. Reusing a former boundary clears its inactive destination
items before transferring the current source state, preventing stale resurrection.

All mutation claims acquire the account calendar lock before profile/week locks.
Calendar-dependent writes carry the last authoritative `calendarRevision` and
reject outdated clients with `stale_version`. This concurrency metadata is
excluded from the business-intent request hash so a confirmed operation remains
replayable after its own calendar revision changes. Preference updates and all
regrouping commit or roll back together; no browser cache is authoritative.

Generation intents and drafts carry `selectedDates`. Repository and RPC validation
require a unique, nonempty subset of the displayed seven-day range and reject
assignments outside it. Preview basis includes profile/calendar state, recipes,
plans, groceries, targets and logs; stale data requires renewed review. These
changes do not address the separately deferred mobile unresolved-meal report.

Migration preflight for `20261017011755_configurable_week_starts.sql`: local and
linked history matched through `20261016075845`; the linked dry run was up to date.
Normalized dumps of public/private schemas matched exactly before implementation.
No history repair or unrelated migration was needed. Verification artifacts are
kept under ignored `output/calendar/verification/`.

Deployment verification (2026-10-17): the linked project applied only
`20261017011755`; migration history matches and the subsequent dry run is up to
date. Normalized deployed public/private schemas match the verified local schema.
All 240 latest prescribed rows were regrouped with zero changed or missing
prescription facts, and original versions remain retained. Authenticated owner
week reads and the preference RPC, cross-user isolation, and anonymous denial
passed in a rolled-back verification transaction. That migration checkpoint
verified the frontend locally; it did not publish a hosted frontend release.

Verification: 425 local tests, 22 repository integration tests, 1,110 database
assertions, the 31-wrapper local RPC smoke test, and the concurrency script passed.
Desktop/mobile browser flows passed including keyboard selection, enlarged text,
reduced motion, selected-day generation, and retained input after failed saves.
Typecheck, ESLint and the Next.js production build passed. Database lint retains
only the existing unused `p_payload` warning in `claim_deleted_recipe_images`.

Frontend delivery uses the existing Vercel project `cali-exercise-meal-planner`
and production domain `https://cali-meal-planner.vercel.app`. Its GitHub
integration deploys `main`. Release verification must match the production
deployment's source commit to the pushed Git head and confirm the production
alias is ready. Both calendar migrations above are already deployed; packaging
the frontend does not require reapplying them.

Both GitHub Actions jobs pin `ubuntu-24.04` for compatibility with the pinned
Playwright 1.58.2 browser installer. Avoid a moving `ubuntu-latest` image until
the installed Playwright version supports its operating system.

### Approved account recipes as shared defaults

Forward migrations publish approved snapshots as new system meal and food rows,
using stable IDs and no private food dependencies. Personal records and logged
history remain intact, apart from the specifically authorized Hainanese water
correction. Existing RLS exposes shared rows to current and future accounts
without per-user backfill or new client write grants. Approved covers are bundled
assets; client and existing server asset validation are extended together. No
private upload paths or author identifiers appear in the published copies.

### October 19, 2026 release continuation review

The author-created commits and applied migrations were preserved. All 85 local
migration versions match the linked history, and linked push dry-run reports no
pending changes. Replaying every migration, including the generated remote-schema
migration, produces an identical public/private schema (SHA-256
`d8b68e6fbcdf10c46512e8b4531cbafa40d586a2b09e52a6d08a0f779379d273`).
Committed generated database types match a fresh linked generation. Client table
writes and anonymous/private grocery-spending execution remain denied; the
updated-at trigger's controlled `pg_catalog` search path is intentional.

The full local reset, 1,157 pgTAP assertions, 24 repository integration tests,
468 local tests, TypeScript, ESLint and the production build passed. Affected
browser scenarios cover quantity editing/retries/stale review, weekly spending,
week-isolated groceries, unresolved planned slots, ingredient nutrition-basis
review and the three shared recipe covers on desktop and mobile. Quantity layout
checks include 320/390/430/668/767/768/1440px, enlarged text and reduced motion.
A prior exact-text ingredient selector was corrected to account for its custom
badge; grocery generation fixtures explicitly select their four reference
recipes rather than assuming the shared catalog contains only four recipes.
Supabase CLI stays pinned to 2.118.0 for reproducible migration tooling.

Database lint retains the existing unused `p_payload` warning on the service-only
recipe-image cleanup wrapper; no new database error was introduced. No migration
was reapplied to the linked project during this review.

The local port-3000 server encountered an existing Windows Turbopack junction
error in its generated cache. Only the agent-started process was stopped; its
`.next/dev` directory was moved aside and the server restarted outside the
sandbox. A fresh Settings-page HEAD request returned HTTP 200. Browser test
build output remains separately scoped to `.next-browser-tests`.

Local IPv4 previews explicitly allow `127.0.0.1` and the computer's current
external IPv4 interface addresses through Next.js `allowedDevOrigins`. Addresses
are discovered when the server starts so LAN previews continue working after
DHCP changes. The default `localhost` permission alone does not allow these
development hostnames to use HMR and debugging endpoints. After changing
the dev host or restarting/rebuilding the server, reload the page to replace
stale JavaScript and Server Action references. This allowlist is development-only
and does not change production authentication or database permissions.

Browser UUIDs for draft retry keys, planning seeds, uploads, and entity IDs use
`src/utility/uuid.ts`. Prefer native `crypto.randomUUID()` when available; plain
HTTP LAN previews use `crypto.getRandomValues()` with UUID v4 version/variant
bits instead. Direct unguarded `randomUUID()` calls can crash client rendering
on these origins. The helper requires a cryptographic random source and does
not replace retained idempotency keys when retrying the same intent.

## Cooking group persistence and privacy

Typed Context/repository intents own membership, invitation review and consent, scoped week reads, server previews, atomic commit, edits and acknowledgments. Shared tables use membership RLS and deny direct client writes. Personal profile and log policies remain owner-only. PINs use cryptographic randomness, digest-only storage, 15-minute one-use expiry, replacement revocation, attempt throttling and short-lived consent reviews. Receipts never retain readable PINs.

The cooking-group-preview Edge Function verifies the bearer token before a service-only helper checks membership and loads private planning facts. The pure deterministic allocator runs server-side. Its sanitized response contains assignments, portions, batches and explanations, plus an opaque 30-minute preview ID. Commit checks the complete planning basis again and atomically saves versioned personal plans, shared references, groceries, attribution and notices. Client-supplied actor IDs never establish authority. Stable idempotency keys replay unchanged retries.

Group locks precede sorted member calendar locks and existing profile/week/receipt locks, including ordinary calendar-dependent mutations. Shared week revisions protect grocery and portion edits. Changed facts require renewed preview review. Private Realtime invalidations contain identifiers only; route/focus/online/reconnect reads and visible-page polling restore authoritative state.

Group assignments reference canonical personal planned-meal identities across versions. Immutable per-owner recipe and food snapshots retain authored measurements and source nutrition; immutable cover objects use reference-aware cleanup and authorized private access after departure or source deletion. Recipe revisions remain separate cooking requirements. Group groceries reconcile whole batches once, and personal groceries exclude those projections. Departure revokes live access and invalidates proposals without copying shared spending. Account deletion removes owned references before catalog cascades.

Unified route composition does not merge persistence scopes. Connected Nutrition always renders owner-only daily data with the shared cooking Overview modal and combined recipe library; connected generation uses only the group preview/commit contract, even with one selected member. A failed membership read blocks generation instead of falling back to personal writes. Connected Grocery uses one shared week and spending model, plus caller-only sharing status and device-local draft recovery. Submission/navigation locks and retry identities coordinate shared operations; read failures never masquerade as empty lists. Connection changes refetch authorized state. Displaying a page never grants consent, but already-authorized interrupted grocery transfers resume on entry. Departure/cache cleanup rules remain authoritative.

Group drafts are keyed by account, group, week and operation and retain input through failures. Stale quantities and amounts require explicit review. Export includes membership, shared weeks and generations, owned assignments and notices, and calendar audits, without other members' health facts or actual logs. Forward migrations, generated contracts, database reset/lint/security tests, repository and Edge verification, and isolated multi-account browser flows gate deployment.

Retained ingredient snapshots include system catalog foods and their trusted serving-option rows. Frozen foods retain original provider IDs in `snapshot_fdc_id`, separate from the live-import uniqueness key; read models expose the original FDC provenance. Changes to a live food basis advance dependent live recipe revisions, so subsequent previews and cooking batches use a new basis while saved ingredient copies remain unchanged. Connection command retries retain their request identity after a lost response; invitation receipts contain no readable PIN, so an unrecoverable invitation requires generating a replacement.

Hosted acceptance uses `SUPABASE_RPC_REMOTE_CONFIRM=ifunkhvbvkdxolhpxjvk` with `node scripts/test-cooking-groups-remote.mjs`. Provide a fresh confirmed disposable pair through the ignored remote-test environment fields. The runner refuses accounts with existing profiles, exercises the production client and authenticated preview/commit paths in separate browser contexts, saves sanitized screenshot evidence, and deletes only that verified disposable pair through the authorized account RPC. It never stores browser sessions or prints credentials. Before client deployment, `COOKING_TEST_BASE_URL=http://127.0.0.1:3000` tests the reviewed local client against the linked backend; this is backend acceptance, not evidence that the hosted client has been released. Only the configured production URL and that explicit local origin are accepted.


### Recipe library identity and live cooking reads

The authorized cooking-week read model includes recipeOrigins for the caller's immutable copies, canonical default IDs, source-owner display names and resolved per-serving card calories. Identity-based presentation merges owned and shared recipes without changing stored records or conflating equal names. Personal archive preferences remain owner-only. The combined library retains owned actions and uses the existing private recipe read/copy path for other members.

Current cooking summaries are computed server-side from live canonical assignments and their immutable recipe snapshots, grouped by source recipe and saved revision. Whole-batch rounding matches shared grocery reconciliation. Skipped portions contribute zero cooking capacity while remaining visible in distribution; planned assignments linked to actual logs remain planned facts. Source changes, archival and departure never replace saved recipe yields with live catalog values. Opening Overview is read-only and does not acknowledge generation notices, regenerate groceries or update attribution. Historical generation summaries remain separately labeled.

The forward read-model migration adds no tables or direct write permissions. The private baseline and recipe helpers remain non-executable by clients, with public membership authorization and explicit grants preserved. Manual TypeScript JSON contracts expand alongside the read model; public RPC signatures remain unchanged. Local reset, pgTAP/privacy tests, repository and multi-account browser verification, generated-contract verification and linked schema/history preflight gate rollout.

On 2026-10-20, migrations `20261020024839` and `20261020074601` were deployed after an exact schema comparison with the 95-version linked baseline and a clean replay of all 97 versions. Post-deployment history is aligned, the linked dry run is up to date, and the deployed public/private schema matches the tested local schema. Linked public generated contracts remain unchanged. Database verification passed 1,288 assertions across 39 files; lint retains only the pre-existing unused-parameter warning in `claim_deleted_recipe_images`.

Client verification passed 504 local tests, 25 repository tests, both multi-account browser flows and eight individual Nutrition regressions, plus their fixture setup/cleanup. Overview was checked at 320, 390, 760 and 1440 pixels, 200% text and reduced motion. Production build verification used the supported webpack build option.

On 2026-10-21, the complete guarded smoke runner passed against the linked backend using the local client at `http://127.0.0.1:3000` and a fresh confirmed disposable pair. It verified onboarding, connection consent, default-recipe deduplication, empty and populated Cooking overview, shared weekly generation, cross-route recipient notice acknowledgment, and saving PHP 1,250.50 with visibility from both members after navigation. The runner exited successfully after account cleanup; an independent read-only check confirmed no accounts from either continuation test pair remained. TypeScript, ESLint and all 504 local tests were also reverified. This supersedes the earlier five-second shared-spending timeout and completes this local-client/linked-backend smoke acceptance; it does not establish a hosted client release.

The standalone runner records milestone output, screenshots of each member's shared-spending result, and best-effort Nutrition/Grocery screenshots on failure before fixture cleanup. Sanitized evidence is under ignored `output/grocery-amount/`, including `continuation-remote-browser.log`, `group-hosted-spending-editor.png` and `group-hosted-spending-member.png`; disposable credentials are removed after verification. The successful continuation used webpack with normal Windows filesystem permissions. An earlier sandboxed Turbopack attempt failed before onboarding due to a `sharp` junction error and cleaned up its fixtures; the sandboxed local test transform failures also cleared when rerun with normal filesystem permissions.


### Recipe card presentation provenance

Recipe resource pills share a regular/compact presentation component. Calories remain per-serving estimates and yield remains whole-recipe servings; card density changes never alter calculations. Edited-default display names derive from existing catalog replacement links for owned recipes. The membership-authorized shared library adds only a boolean `isEditedDefault`, resolved by its private helper from the indexed replacement relationship with matching recipe ownership. It exposes no catalog preference rows or health data. The helper preserves its VOLATILE declaration, empty search path, and revoked client execution. Display annotations never modify saved names, recipe identities, revisions, drafts, or historical plan/log references.

## Advisory generation policy and private review snapshots

### Resulting-day preview — 2026-11-03

CardSwiper is a controlled, reusable presentation component. Dialogs own selections, serving limits and planning mutations; the swiper owns its active recipe ID, decision history and opaque per-item undo snapshots, disclosure and gesture state. Fresh/discarded inputs have no recipes selected. New group selections and Select all initialize maxBatches to 1 regardless of member count; restored values remain intact. Unselected batch text is staged locally by recipe ID/revision and reaches input only on Add. Selected batch edits retain authoritative validation and debounce. Actual choice changes use existing preview/acknowledgment handlers; no-op decisions, demonstration and browsing do not write drafts or request previews.

The pure cardSwiper utility maps bounded distance to left/skip or right/add. Native pointer capture begins after horizontal intent is established, with pan-y/pinch-zoom and interactive-child exclusions. Cancellation never commits; a synchronous decision lock prevents duplicates during exit. Decisions and undo history are recorded before animation, preserving choices if navigation interrupts it. The selected recipe/version basis resets local deck history while step navigation preserves it; Discard remounts the deck and resets staged controls. The reduced-motion subscription uses an SSR-safe external-store snapshot. Intersection observation starts the once-per-session teaching hint only when both card and actions are visible. All observers, listeners, capture and timers are cleaned up on step exit or disabling. No motion dependency, draft schema or backend/save contract change is required.

Classic Stack verification on 2026-11-04 passes TypeScript, ESLint, production
build and 774 local tests. Focused desktop/mobile browser scenarios pass teaching
feedback, mouse and real touch gestures, cancellation, vertical scrolling, Undo,
keyboard alternatives, repeated-click protection, no-op acknowledgment retention,
batch staging/validation, restored drafts, discard, preview failure/retry,
idempotent saving and recipient privacy. Layout checks cover 320, 409 and 1440px,
200% text, reduced motion and both modal-body/footer overflow. Review rows and
navigation adapt with container queries, and acknowledgment/removal controls wrap
at enlarged text. Touch handling ignores capture-loss events bubbling from an
image when its implicit capture transfers to the card. Production verification
runs after the isolated browser server finishes writing its route-type artifacts.

The generation wizard is presentation state owned by each mounted dialog.
Onboarding and both dialogs share Stepper and StepperActions; Modal accepts an
optional bounded header stepper. GenerationStep keeps inactive panels mounted
with native hidden semantics so local preview/disclosure/input state survives
Back/Continue without entering the focus order. Step changes focus the heading
and reset only the modal body scroll. They do not change generation inputs,
draft persistence, Context/repository contracts, preview identities or backend
requests. Restored drafts start at step one with the existing fresh-review rule.
GenerationDraftNotice shares the scoped discard action across personal and group
dialogs. Discard drains queued draft writes before clearing and re-reading the
account/week key, including the group ID for group drafts. Write guards prevent
older choices being queued during clearing. A reset builds fresh inputs and retry
identity, clears acknowledgment and local editors, remounts presentation panels,
and focuses/scrolls to step one. Untouched reset inputs skip autosave; later edits
resume it. Group preview effects cancel their previous response handler during
discard and require a fresh preview. A remaining stored draft reports failure
without resetting inputs. No durable mutation or draft schema change is involved.

Draft-discard verification on 2026-11-04 passes TypeScript, ESLint, production
build, 767 local tests and six focused browser checks including fixture lifecycle.
Desktop/mobile checks cover scoped clearing, storage failure/retry, later autosave,
unchanged planned meals, delayed-preview rejection, focus/scroll reset and existing
generation/save flows. Restored notices pass 320, 409 and 1440px layouts with
normal/200% text, keyboard interaction and reduced motion; layout detection is clean.

Required selection/number checks gate forward navigation; authoritative save
checks remain unchanged and Save is composed only in the final Review step.
The connected flow has five steps: Setup, recipes, preview, cooking requirements
and review. Both dialogs compose recipe warnings within final Review before the
acknowledgment, retaining the existing removal, preview refresh and review reset. Setup composes the existing people/day/mode fieldsets
and gates Continue on both member and date selections. Their Review edit actions
share the Setup destination. Personal generation also has five steps: days,
recipes, preview, unused servings and Review.

ReviewDisclosure owns native details/summary state and the section-scoped
Collapse all action. RecipeWarningReview uses it only when collapsible is opted
in; DailyWarningReview adds the same optional prop, defaulting to false. Both
Generate dialogs opt in; other callers retain full warning presentation by
default. GenerationSummary omits recorded warning lists from its presentation.
Recipe/day/meal-time counts stay visible when collapsed. Preview identity keys
reset all disclosures for new results; mounted GenerationStep panels preserve
them while navigating. Collapse focuses the summary and uses instant nearest
scrolling inside the existing modal. Group header HelpPopover content is keyed
by step/session for Setup, recipe selection and Review, so guidance cannot remain
open with stale content. Personal help is also keyed without changing its copy.
Help/disclosure state is local presentation: no draft, preview, acknowledgment or
save-payload changes occur. Existing recipe-removal handlers still own invalidation.

The 2026-11-05 disclosure refinement passed 781 local tests across 110 files,
TypeScript, ESLint and the production build. Desktop/mobile generation acceptance
passed with fixture setup/cleanup, covering complete warning sections, independent
collapse actions, keyboard/focus return, acknowledgment and request preservation,
step navigation, recipe removal, historical review, retry and final saving.
Both dialogs were checked at 320/390/409/1440px with 200% text and reduced motion;
expanded review content reports no horizontal overflow.

Warnings-in-Review verification on 2026-11-03: both five-step flows pass
TypeScript, ESLint, production build and 767 local tests. Four focused browser
checks pass, including desktop/mobile generation and fixture setup/cleanup.
Warnings appear only in Review, keep disclosure state during navigation, and
recipe removal stays on Review while clearing acknowledgment and refreshing the
preview. Coverage includes selection gates, Setup edit shortcuts, portions,
failure/retry, recovered drafts, save locks and final saving. All five connected
pages pass at 320, 409 and 1440px with normal/200% text and reduced motion; the
layout scan has no findings. Daily-warning assertions allow valid multiple
one-serving assignments on a day rather than assuming one assignment per date.

Earlier combined Setup verification on 2026-11-03: TypeScript, ESLint, production build,
767 local tests and four focused browser checks pass, including desktop/mobile
generation and fixture setup/cleanup. The group flow verifies both Setup selection
gates, all three Review shortcuts returning to Setup with retained values and
acknowledgment, and no extra preview requests during navigation. All six group
pages pass at 320, 409 and 1440px with 200% text and reduced motion, including
portion validation, preview failure/retry, zero-assignment save blocking and
final saving. The personal six-step recovery/retry flow passes in the same run.
The layout scan reports no findings. Production build verification runs after
the isolated browser server finishes regenerating its route-type artifacts.

Initial eight-step wizard verification on 2026-11-03: TypeScript, ESLint, production build and 767
local tests pass. The focused desktop/mobile browser run passes generation
selection gates, heading focus, warning disclosure retention, preview selection,
Back/Continue/Edit navigation without new preview requests, recovered drafts,
save locks, unchanged retry identity, invalid portions, preview failure/retry,
zero-assignment save denial and private recipient notices. All eight connected
steps were checked at 320, 409 and 1440px with 200% text and reduced motion.
The existing onboarding recovery/failure/save flow also passes in both browser
projects after extracting the shared Stepper; the run totals six passing checks
including fixture setup/cleanup. Layout detection reports no findings.

GroupPreview adds resultingMeals and replacement IDs to the existing Edge response.
The service-only store_group_planning_preview RPC assembles selected-date/member
planned facts under the group lock and basis check using the private
cooking_resulting_meals helper. The active canonical personal plan owns retained
rows; shared references are not appended again. Replacements match member/meal
identities. Saved portion nutrition is retained without rescaling; new portions
use existing normalization. Skipped rows are excluded; linked prescriptions stay.

Only presentation fields are returned: no health inputs, actual logs or another
member’s review. Private cover access is unchanged. The resulting-day collection
is response-only, absent from generation summaries, browser drafts and the general
shared-week cache. The unchanged Edge handler exposes the additive RPC response;
old clients ignore the extra field. New clients reject a missing collection instead
of presenting a partial day. Allocation and commit contracts remain unchanged.

DailyPlanPreview owns transient person/date selection. DayStrip’s optional
availableDates constrains preview navigation without changing existing callers.
Both dialogs and Nutrition reuse PlannedMealSummary. Native label/checkbox
semantics make the acknowledgment panel toggle once.

Preflight baseline 20261101010000: the clean local rebuild and linked project
matched all 12 release-schema-fingerprint categories, including routine digest
3c8ec088f3d3ce5e7d5c833615ccad90 and routine-grant digest
64e51da65a3fb54db6a3215443e71297. Linked/local history matched and the initial
dry run had no pending migrations. Forward migrations are 20261103010000_generation_daily_preview and
20261103011000_authorized_preview_covers; no history repair is required. The
second reuses uploaded paths only where the existing group image policy already
permits access; storage policies and grants remain unchanged.

Deployment verification on 2026-11-03: all 123 linked/local migration versions
match through 20261103011000 and the dry run is up to date. All 12 schema
fingerprint categories match the final clean local rebuild; the routine digest
is 557b72e6e0bb5e4276ee39db2f8a27bb. Linked type regeneration leaves the public
contract unchanged. The rollback-only deployment smoke verifies retained/new
rows, outsider denial, commit and retry; no fixture accounts remain and live
planned-row counts are unchanged. Anonymous Edge requests return 401.

Local verification passes 765 utility/component/service tests, 38 repository
integration tests, and 1,603 pgTAP assertions after a clean reset with both forward
migrations. TypeScript, ESLint and the production build pass. Focused desktop and
mobile browser acceptance covers warning disclosure, native checkbox toggling,
person/date navigation, kept meals, serving edits, failure/retry and empty save
gating at 320–1440px including 409×930, 200% text and reduced motion. The selected-
date calendar regression also passes. Browser acceptance uses the local backend;
separate rollback checks verify the linked backend. Hosted frontend acceptance
remains a separate release step. Older broad browser scenarios
still contain obsolete recipe-editor selectors and are not a full-suite release
gate result for this change.

New individual and connected generation use advisory_v1. Pure TypeScript and
private SQL helpers separate structural validity from preference review. Cooking
time, eating style, allergies/avoided foods, nutrition provenance and carbohydrate
preferences do not exclude recipes or reduce portions. Cost scores resolve to
zero for all identities; saved preferences remain intact. Authorization, recipe
revisions, numeric nutrition/yields, eligible goals/dates, occupied/protected slots,
portion/batch capacity, concurrency and calorie checks remain server validated.
Missing nutrients are never fabricated or treated as known zero.

meal_plans.preference_policy defaults existing versions to enforced. Authorized
generation sets advisory_v1 on a new version; later edit/calendar copies inherit
their parent's policy through the server trigger. Ordinary client payloads cannot
change it. Constraint snapshots and target calculations remain intact. Historical
enforced versions retain preference validation.

Individual generation requires acknowledgment and a review-policy version.
Both dialog freshness bases include the policy; legacy drafts retain selections
but regenerate and clear acknowledgment. Connected service-only previews use the
advisory allocator; commit checks the current full basis. Existing operational
warnings: string[] remain alongside typed recipe/daily warnings with stable
codes, recipe IDs/revisions and optional dates.

The service-only preview store computes recipient reviews from private saved
facts, returning only the actor's detailed review. Its private map never enters
the shared generation summary, broadcasts or logs. Commit stores each recipient's
snapshot in cooking_generation_notices.preference_review. Owner-only RLS,
server-derived identity, membership authorization, controlled search_path and
revoked private-helper execution remain authoritative. Summary reads expose only
the caller's review; per-account counts derive from saved assignments. Later
settings/plan edits never rewrite snapshots. Forward migration 20261022020800
adds no cost column and changes no historical plans/logs. Clean local replay,
pgTAP/RLS, generated types, client tests and isolated authenticated browser checks
gate verified linked rollout.


### October 22 advisory rollout verification

Migration 20261022020800 was deployed after exact comparison with the unchanged
98-version linked baseline, a clean replay of all 99 migrations, 1,342 database
assertions across 41 files, and database lint with only the existing unused
claim_deleted_recipe_images parameter warning. Post-deployment history has 99
matching versions, the dry run is up to date, and all 12 public/private schema
fingerprint groups match the tested local schema. Linked-generated public types
include the server-owned policy and owner-private review columns.

Client verification passed TypeScript, ESLint, 549 tests across 81 local files,
24 repository integration tests, and 10 isolated production browser checks.
Desktop/mobile coverage includes both advisory Generate flows, removal and renewed
acknowledgment, matched/unmeasured ingredients, above-threshold carbohydrates,
same-name members, private recipient notices, existing cooking regressions,
320–1440px layouts, 200% text, keyboard access and reduced motion. The updated
cooking-group-preview Edge Function preserves its deployed gateway setting and
unchanged auth.getUser bearer validation; deployed anonymous access returns 401.
The production frontend uses the verified webpack build on the existing Cali
Vercel project. Verification did not generate or edit real members' plans or logs.


The final provenance follow-up, migration 20261022050100, corrects source and
confidence labels for future ingredient-based prescriptions: AI inputs retain
low confidence and manual inputs retain their recorded uncertainty. Macro and
fiber calculations, supplied-nutrition handling and historical records are not
changed. The tested local migration chain and linked history now contain 100
versions, the linked dry run is up to date, and all 12 final schema groups match.
The final dedicated advisory desktop/mobile flows were rerun successfully after
this correction. Both forward migrations were deployed under the repository's
standing authorization; no real member plan was generated for verification.

### Future generation policy changes

The deferred product decisions for cost, cooking time, eating style, allergies /
foods to avoid and carbohydrate preferences are tracked in
[FEATURES.md](FEATURES.md#deferred-weekly-generation-validation-work). This is
follow-up work, not authorization to restore preference exclusions in the current
release. `advisory_v1` remains the implemented policy for new Generate plans.

Any later enforcement change must use an explicit versioned policy and review
contract rather than changing the meaning of an existing saved policy. Keep the
TypeScript assessment/allocation helpers, preview contracts, Edge allocator,
generation RPCs, constraint triggers and edit/calendar-copy paths consistent.
Clients must not choose or upgrade a server-owned plan policy through an ordinary
edit payload. Do not bypass validation by clearing stored preferences, allergy
terms, constraint snapshots or target inputs.

Policy changes invalidate preview/draft freshness and acknowledgment while
retaining recoverable selections. Existing `enforced` and `advisory_v1` plan
versions, completed history, nutrition provenance and owner-private warning
snapshots retain their recorded meaning. Continue exposing only the viewer's
detailed review in connected previews and only each recipient's immutable review
through owner-private notices; group-readable summaries, broadcasts and logs
must not gain another member's personal checks or thresholds.

Verification must distinguish preference outcomes from structural failures and
exercise preview, commit and later-edit parity. Include unknown metadata,
unmeasured/estimated ingredients, retained and logged meals, portion and batch
capacity, revisions/concurrency, policy-forgery denial, anonymous/nonmember
denial and cross-member review isolation. Use forward migrations, generated
contracts, local database verification and the repository's linked migration
preflight for any eventual rollout. This documentation follow-up changes no
runtime behavior, schema, saved settings or plan data.


## Shared daily meal entry and planned actions

Home reads the same focused nutrition week as Nutrition and merges referenced
recipes/foods through nutritionWeekSnapshot. A pure dailyMealRows projection
orders slots, excludes skipped prescriptions, replaces linked planned rows with
historical actual entries, groups meal ingredients once, and labels missing
nutrition without inventing zero. Summary rings/macros still use actual intake.
Home's logged checkmark calls the existing revision-checked deleteLoggedMeal
or deleteNutrition action using the projection's explicit record kind and ID.
Grouped deletion removes its historical ingredient snapshots atomically;
prescriptions stay intact and become visible again through the same projection.
Deletion returns a typed success flag and accepts a stable retry key. Pending
actions lock competing controls; failed undo retains the record, while success
refreshes the authoritative week and returns focus to the meal-slot plus.
The shared Add meal dialog extracts the existing guided/manual flows, retains
account/date/slot draft identities, and scopes durable actions to that week.

removePlannedMeal is an owner-scoped typed intent implemented through the existing
edit_meal_plan RPC and its version/idempotency/calendar guards. Forward migration
20261022061624 rejects omission of linked logged prescriptions and explicitly
reconciles affected shared weeks when no planned INSERT remains to trigger it.
Historical assignment records, generation summaries and plan versions remain.
Shared edits and planned logging acquire group/profile/week locks consistently.
The optional singlePlannedPortion intent on linked food/recipe logs prevents
one-tap duplicates under concurrent calls while preserving explicitly reviewed
legacy additional portions. Retries reuse their keys; failure preserves the
current row/draft. Private helpers remain non-executable by clients and public
wrappers retain authenticated grants and server-derived ownership. No tables,
planner calculations, preference-policy rules or nutrition formulas change.


## Reviewed manual planning policy

`AddPlannedMealInput` optionally carries `reviewAcknowledged: true` and
`reviewPolicyVersion: "advisory_v1"`. The shared selection panel sends the
displayed profile revision and applicable saved-recipe revision through existing
expected-version guards. `mealEntryReview` reuses the individual daily
carbohydrate assessment, retained prescriptions and linked-log deduplication;
personal details come only from the signed-in viewer snapshot. It does not
change stored preferences or fabricate unknown nutrition.

Forward migration `20261025035351_reviewed_manual_meal_planning.sql` extends the
existing authorized add RPC's JSON contract. After authorization, idempotency,
group/profile/week locks, target eligibility, plan/grocery concurrency and selected
recipe validation, the reviewed intent requests advisory policy only around the
server-owned plan INSERT. The prior transaction setting is restored, including
on failure. Preference snapshots remain intact and previous enforced versions
are preserved. Existing policy capture handles subsequent edits/calendar copies;
ordinary edit payloads cannot choose policy. The AI-source trigger reads the
stored plan policy, permitting usable estimated nutrition in advisory versions
and retaining restrictions on enforced versions. The add helper separately
preserves unacknowledged legacy-source restrictions. Trusted generation keeps
its existing revision validation and deterministic allocation.

No public RPC signature, table, RLS policy or grant is expanded. Private helpers
remain revoked from public/anonymous/authenticated callers. New manual additions
use existing atomic grocery reconciliation, ownership, numeric and portion
validation; failures retain drafts and submitted identity. Verification covers
empty and enforced weeks, stale reviews, fractional supplied/estimated values,
retries, ordinary-edit forgery, later edits/calendar copies, grocery/history
preservation and cross-owner/anonymous denial.

Verified linked rollout on 2026-10-25: all 102 local/remote migration versions
align and all 12 schema fingerprint groups match the locally replayed schema.
The forward migration changes only two private function bodies and preserves
existing table, policy and grant fingerprints. Regenerated public database
types are unchanged. Deployed checks confirm authenticated wrapper access,
anonymous/private-helper denial, owner-table RLS, direct-write denial and an
unauthenticated RPC rejection before mutation.


## Home activity cards and shared step editing

Home derives weekly workout completion and today's action state in pure presentation
utilities, preserving the existing energy estimators. Start/Resume uses the existing
logger; a completed workout links to Workouts to avoid its automatic session creation.
One workout card replaces duplicated responsive summaries. Today's step summary and
seven day rows use the snapshot's owner-scoped dailySteps and saved week-start setting.

DailyStepEditor is shared by Activity and Home's fixed-date modal. Existing authorized
saveDailySteps/deleteDailySteps, revision checks, retryLast and conflict reapply remain
the durable boundary. Both hosts use daily-steps:YYYY-MM-DD account-scoped drafts.
A shared per-account/date promise queue serializes writes across editor lifetimes;
reads await preceding writes and confirmed save/removal enqueues clearing after all
writes. Cancellation does not clear drafts. Pending state locks inputs and modal
dismissal; success applies authoritative state and restores the date action's focus.
This refactor adds no schema, RPC, nutrition-target or workout-calculation changes.

### Unified shared grocery ownership

Connected Grocery uses the existing Context → cooking-group repository → authorized
RPC path. `get_grocery_sharing_status` returns only the caller’s consent, progress,
next source/destination revisions and historical week mappings. `share_cooking_groceries`
records consent for the current membership incarnation and transfers one source week
per transaction. Private consent/receipt tables have RLS and no client grants.
Receipts uniquely identify source headers across groups; retries cannot duplicate
items or add recorded centavos again. Source headers/items remain owner-readable
for audit/export and internal Nutrition revision checks, but are not a second
shopping interface. Direct personal grocery RPCs preserve their existing preflight
and reject writes once shared ownership is enabled.

Shared reconciliation retains the frozen-recipe/batch calculation and adds consenting
members’ independent requirements with stable source-item identities. It excludes
existing cooking assignments, retains shared overrides and purchase state, and
refreshes after independent planned-meal changes. Original imported records remain
distinct; no fuzzy matching or automatic quantity conversion combines purchases.
Recorded amounts add as exact integer centavos, with overflow rolling back the
whole source week. Missing amounts remain distinct from recorded zero.

Membership deletion archives transferred personal headers and ends consent. Shared
purchases remain group-owned; active-only personal week/app-ID uniqueness permits
fresh personal shopping without copying transferred history. Historical source
identities and transfer receipts remain intact. A new membership requires new
consent and cannot re-import a previously transferred header.
Calendar regrouping propagates receipts to replacement personal headers without
adding spending again and retains shared source-item identities. Group calendar
changes wait until any consented transfer has finished, preventing mixed baselines.

Local draft recovery remains account-scoped. Historical custom, quantity and amount
drafts are reviewed against the destination week; recovery itself publishes nothing.
Saving uses the group revision and a stable request identity, clears the source
draft only after success, and requires review after a stale baseline. Grocery
failures retain saved records and draft input rather than presenting local edits
as persisted group state.


### Grocery consent in account connection

Generate PIN and Connect and share require the versioned `all-weeks-v1` grocery-sharing acknowledgment. Consent is recorded in the same transaction as the successful invitation or membership change, before its receipt completes; failed commands record no consent. Historical imports remain per-week operations through the existing transfer RPC and durable receipts. Old invite/join payloads without the disclosure version return an explicit refresh-required conflict.

A private, RLS-protected prompt-dismissal table scopes Not now, close and Escape to the authenticated caller’s current group and membership joined-at value. The existing sharing RPC accepts the typed dismiss-grocery-sharing action with membership and revision checks; sharing status returns promptDismissed only for that caller. Dismissal never creates consent. Membership deletion clears dismissal; existing consent and import receipts remain governed by the established departure policy. Settings provides deliberate reopening, while Groceries prompts only unacknowledged memberships. Authorized interrupted transfers resume on screen entry with compact error/retry feedback and retained request identities. Unsaved drafts still require review.

### Initial account session recovery

Initial account reads recover once from an explicitly expired JWT by forcing a
Supabase session refresh and retrying the read. This covers a device clock that
considers a server-expired token current. The retry rechecks the authenticated
account identity and never publishes a partial snapshot or replays a mutation.
Network and unrelated database failures retain the normal error/retry behavior;
another expiry after refresh is surfaced without an authentication loop.

### Remembered recipe conversions: rollout evidence (2026-10-27)

The conversion rollout adds `20261027122222_remembered_recipe_conversions`,
`20261027122932_conversion_api_boundary`, and
`20261027123522_conversion_lookup_volatility`. Before deployment, the linked
baseline through `20261027064923` matched a clean local migration replay across
all 12 schema fingerprint groups. The deployment dry run contained exactly the
three conversion migrations, with no seed or role changes. After deployment,
all 112 local/remote migration versions and all 12 schema fingerprint groups
matched; the subsequent dry run reported no pending changes. Public database
types were regenerated from the linked schema.

Verification passed 687 local tests, 33 repository integration tests, and 1,489
database assertions across 46 files after a clean local reset. The database
linter reported only the existing unused `p_payload` warning in
`public.claim_deleted_recipe_images`. Deployed transactional checks confirmed
authenticated conversion lookup, owner-only library reads, anonymous denial,
and direct-write denial. TypeScript, ESLint, and the production build passed.

Two focused browser flows passed at mobile (412 × 930) and desktop (1440 × 930)
viewports, including enlarged text, keyboard interaction, alternate-unit saving,
reuse, explicit conflict selection, recovered drafts, stale responses, failed
lookup with manual confirmation, and cancellation. These browser checks used
disposable local accounts and did not change the user's recipes. They verify
the conversion flow rather than claiming a run of the entire browser suite.


### Independent cooking rows and recipe nutrition

Optional meals.cooking_ingredients JSONB stores the complete ordered, stable-ID
cooking list; optional meals.nutrition_input stores method, entered macro basis
and source values. Legacy meals infer their mode from provided_nutrition. Existing
meal_ingredients remain the nutrition-serving representation. The new cooking
list wins for display and shopping whenever present, preventing duplicate rows.
There are no synthetic foods or zero-weight nutrition servings. Source macros
normalize into the existing provided_nutrition per-serving contract at save time;
server validation checks agreement with source values and yield atomically.

Recipe editor optional custom-nutrition drafts are keyed by stable cooking-row
identity inside the existing account-scoped recoverable draft. Applying a complete
record links one food to that row without replacing its committed measurement or
confirmed factors. Unapplied records are omitted from newFoods and recipe payloads;
they never alter provided_nutrition or block a valid recipe-wide save. Legacy custom
drafts can explicitly become cooking rows without inventing an amount or weight.
This editor behavior uses the existing storage/RPC contracts and adds no schema.
New unplanned recipe saves omit grocery payloads and grocery revisions. All recipe
saves omit absent or mismatched-week grocery values rather than manufacturing a
header or serializing JSON null, which the legacy RPC treats as a list update. The authoritative save still reconciles
applicable grocery weeks, retaining checks for actual grocery writes.

Existing authorized save/copy RPCs own metadata, validation and retry receipts.
Cooking rows authorize optional food links against the caller's owned/system foods.
Learning requires a real authorized identity and completed factors; no unfinished
conversion or free-text name teaches the library. Focused group reads include
linked conversion foods. Frozen copies clone food links and insert complete
metadata before immutable-copy guards apply. Export inherits these meal fields;
account deletion follows existing owner cascades. New private helpers have no
client execution grants and table writes remain denied.

Native-unit grocery reconciliation preserves legacy calculation when the new list
is absent. Otherwise stable source/row identities plus canonical units identify
requirements, preserving existing revision checks, override/checked/removal merge
behavior. Personal portions and shared whole-batch requirements remain distinct.
JSON metadata is bounded to the existing 100-ingredient limit. Client normalization,
repository payload checks and RPC validation are covered by matching tests.


Recipe nutrition rollout verification (2026-10-28): six forward migrations from
20261027165719 through 20261027172255 were replayed by a clean local reset and
deployed after the linked baseline matched all 12 schema fingerprint groups.
The tested and deployed schemas match all 12 groups; all 118 local/remote migration
versions agree and the final linked dry run is up to date. Generated public types
were refreshed from that linked schema. A deployed authenticated save of cooking
rows without foods verified source-basis storage and privilege denial inside a
transaction that was rolled back, leaving no verification recipe behind.

Verification passed 703 local tests, 35 repository tests, and 1,513 database
assertions across 47 files. TypeScript, ESLint and production build passed. Focused
browser coverage passed Create/Edit and remembered-conversion flows on mobile and
desktop, including 200% text, source basis/yield, mode switching, recovery, explicit
replacement measurements, stale requests, lookup failure and cancellation. One
combined desktop run encountered a malformed development chunk; the automation-only
build cache was cleared and its full desktop flow passed on a fresh server. The
user's port-3000 server remained separate. Database lint reports only the existing
unused p_payload warning in claim_deleted_recipe_images.

### Grocery extra category classification and preferences

The pure groceryCategory utility owns a versioned dictionary and normalized full-name keys. Exact aliases and full phrase coverage precede conservative Damerau-Levenshtein matching: one edit for words at least five characters, two for words at least ten, no fuzzy short-word matches. Equal-best cross-category candidates resolve to Other. Categories establish no food identity or conversion/aggregation assumptions.

A focused authenticated get_grocery_category_preferences RPC returns scoped name/category/revision records outside AppSnapshot. Personal and group preference rows use distinct scope keys, RLS, no direct client writes and owner/group foreign keys for cleanup. Group reads verify current membership. Reset tombstones retain a null category and incremented revision to prevent stale preference overwrites. Personal preferences are included in account export.

Existing personal add/quantity and shared grocery transactions accept optional category/preference intents, validate manual provenance and enum values, and save item changes and corrections atomically. Preference writes check captured revisions under scope/name locks; list/calendar revisions, group locks and retry receipts remain authoritative. Receipts retain saved items and prior categories for feedback. Automatic acceptance does not teach preferences. Recovered drafts retain explicit intents; late focused reads cannot replace them. Existing row categories survive refresh and transfer without backfill.

Grocery filter and sort preferences are presentation state. The shared list view derives sections from the authoritative week read model without modifying it. Versioned browser-storage keys scope preferences by account, canonical week start, and personal or group list identity. There is no expiration. Reset clears the active key, confirmed account deletion clears that account's keys, and unavailable storage falls back to in-memory preferences for the current visit.

Grocery Edit loads recipe names through the read-only `get_grocery_recipe_sources`
RPC. The lookup matches authoritative ingredient identities in the selected week.
Group sources use saved recipe snapshots and current membership. Transferred
sources also require a matching receipt and active sharing consent. Grocery
saves and local quantity drafts contain no recipe-source data. The shared
generation card reads saved counts from the group week and opens current recipe
details in a Grocery modal through the existing membership-authorized recipe reader.

Grocery category rollout verified on 2026-10-31: forward migration
`20261031010836_grocery_extra_categories.sql` was applied after a clean local
reset, 1,542 database assertions across 48 files, 37 authenticated repository
tests, 735 local tests, TypeScript, ESLint, production build and focused personal/
shared category and quantity browser flows. Mobile checks include 412 x 930 and
200% text. One desktop geometry run encountered a transient detached DOM node;
the complete desktop quantity flow passed on a fresh automation server. The local
Edge Runtime required restarting after reset for existing preview tests. Database
lint retains only the existing unused parameter warning in
`claim_deleted_recipe_images`. All 119 local/linked migration versions and all
12 tested/deployed schema fingerprints match; the final linked dry run contains
no migrations, seeds or roles. Deployed authenticated personal/group preference
reads and privilege-denial smoke checks passed without retaining test data.

Personal and shared grocery add repositories apply the shared formatGroceryItemName utility before building the durable RPC payload. Capitalization is deterministic for retries, preserves remaining casing and does not alter normalized category preference keys. No schema migration or existing-row rewrite is required.

### Focused grocery-name history read

The typed loadGroceryNameSuggestions(query, groupId?) read calls get_grocery_name_suggestions, returning at most twelve deduplicated historical candidates with occurrence count and lastSeenWeek. It reads existing grocery rows rather than maintaining another learned-name store, and remains outside AppSnapshot. Personal reads verify auth.uid(), ownership and active calendar headers; group reads verify and lock current membership before reading that group's saved week JSON. Removed rows are excluded and checked/generated/manual rows are eligible. Existing ownership/list/group indexes support scoped scans; no new index or table is required.

The pure grocerySuggestions utility merges the bounded history with canonical dictionary names, ranks match strength before source/frequency/latest list week/name, and limits UI output to six. Prefix checks treat user punctuation literally rather than as SQL wildcards. Recency uses the actual saved list week because shared grocery headers do not store per-item event timestamps. The API bounds queries to 256 characters, requires authenticated access even for short queries, denies anonymous execution and exposes no private helper execution.

GroceryNameInput keeps read state local, waits 150 ms before history lookup and discards stale query/selection responses. Keyed account/group sessions discard cached candidates on scope changes. Only existing add transactions save chosen names, categories or preferences; draft selection has no durable side effects and preserves captured submission invalidation rules.

Grocery-name suggestions rollout verified on 2026-10-31: migration
`20261031015508_grocery_name_suggestions.sql` passed a clean local reset,
1,560 database assertions across 49 files, 37 authenticated repository tests,
742 local tests, TypeScript, ESLint and production build. Personal/shared browser
flows passed on desktop and 412 x 930 mobile, including 200% text, IME handling,
keyboard/pointer selection, stale/failed reads, recovered drafts and no-save-on-
selection behavior. Existing category/capitalization/retry flows passed, and an
additional lost-response test confirmed that reselecting the unchanged name
preserves the retry key without duplicating the item. Local initialization and
JWT timing retries were required before the final passing runs; authentication
checks were preserved. Database lint retains only the existing unused parameter
warning in claim_deleted_recipe_images. All 120 local/linked migration versions
and all 12 tested/deployed schema fingerprints match, the final dry run has no
pending migrations/seeds/roles, and deployed authenticated personal/group reads
and privilege checks passed without retaining verification data. The live input
was checked with the user's existing draft left unchanged.

## Shared grocery original-adder provenance

Shared Add mutations stamp optional GroceryItem.addedByUserId from the authenticated caller in existing item JSON. Client-supplied authorship never controls this value. Existing reconciliation and calendar copies retain the JSON metadata. The row resolves the display name only from the authorized current-group membership read, using sourceOwner solely as a fallback for transferred manual items. No private profile lookup or snapshot expansion is required. A forward migration backfills only completed, unambiguous per-item Add receipts; unknown actors remain absent, touched weeks increment revision, and existing retry receipts stay immutable. Personal rows and Generated item labels are unaffected.
