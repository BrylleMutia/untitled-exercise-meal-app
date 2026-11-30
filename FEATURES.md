# Cali - Exercise and Meal Planner

Living product contract for a responsive web app built with Next.js, with optional
Progressive Web App (PWA) installation support.

## Shared loading feedback — 2026-11-04

The themed pan animation is the default for asynchronous loading panels. It is
96px square, centered above a descriptive status label when the content region
is at least 240px wide. Narrow regions and compact buttons, checkboxes, favorite
actions and media placeholders retain their existing treatment. Numeric progress
keeps its meaning. Loading never introduces artificial waits; empty, failed and
completed states stop the animation. Reduced motion uses a static pan image.

Generate plan reports cooking-group connection/retry, draft recovery and pending
authoritative previews, including the 350ms debounce. Daily Preview places its
loader below person/date navigation; Recipes to cook shows updating requirements;
other steps show one preview loader below the restored notice. Stale meals and
batches stay hidden. Invalid or missing inputs do not show generation as pending.
Retry cannot fall back to personal planning after an unknown/failed group check.
Ordinary background refreshes preserve the mounted wizard; browsing people or
dates does not request previews or reset acknowledgment.

## MVP-3 handover status — 2026-10-04

Everyday Usability and Choice is implemented: five onboarding groups and reliable
save/retry, fresh-browser account loading, manual steps and separate walking
estimates, remaining-calorie rings, Pilates, custom routine/session versions,
Low-carb/Keto-style planning, shared interaction feedback, and opt-in milestones.
The feature contracts below describe implemented behavior. Local verification
and the shared database rollout were recorded on 2026-10-01. PR #3 merged MVP-3
into `main` on 2026-10-04; candidate and resulting-main CI passed. Hosted
deployment, hosted Auth configuration, staging SMTP, final hosted acceptance,
and release sign-off remain pending. Device sync is deferred;
named custom movements have no automatic progression, and walking estimates
never increase the food target. See [`MVP3_HANDOVER.md`](./MVP3_HANDOVER.md) for
the complete handover and [`MVP_Priority_Matrix.md`](./MVP_Priority_Matrix.md) for
dated evidence. Historical RC3 checks do not establish MVP-3 readiness.

## Product Goal

Help a user follow a realistic workout routine, eat toward a personal goal,
and see whether their habits are working.

The MVP should protect one simple loop:

1. Set up a profile and goal.
2. Receive a weekly workout and meal plan.
3. Complete workouts and log food.
4. Review progress and adjust the next week.

## MVP Definition

The first release is a single-user, mobile-first web app backed by Supabase. It
must work well in a browser at narrow and wide viewport sizes and may be
installable as a PWA. Supabase Auth provides user identity and Supabase Postgres
is the authoritative store for profile data, plans, workout history, nutrition
history, grocery state, and progress data. Private cooking groups are the narrow
exception to the MVP's single-account scope: members explicitly consent to
shared recipes, planned cooking, and groceries. Public profiles, feeds,
messaging, and sharing actual health or activity history remain outside scope.

Browser storage may cache read models and preserve recoverable form or session
drafts, but it is not an alternative source of truth. A network or provider
failure must never silently discard a user input or durable mutation.

The MVP must make all generated content editable. Users must be able to replace
an exercise, change a serving, skip a meal, and record what they actually did.

## Feature Priorities

- P0: Required for the first usable release.
- P1: Useful for a launchable beta, but not required for the first prototype.
- Later: Defer until the core loop has real usage.

## P0 Features

### 1. Onboarding and User Profile

Create or sign in to a Supabase account, then collect the minimum information
needed to produce the first workout plan:

- Birthday (private day/month/year; current age is calculated)
- Sex used for BMR estimation
- Height
- Current weight
- Unit system: metric or imperial
- Training experience
- Available equipment
- Days per week available for training
- Typical workout duration
- Primary goal

Collect these fields progressively before generating a meal plan or refining
recommendations:

- Dietary pattern and food preferences
- Allergies and exclusions, including an explicit "none known" choice
- Cooking time and meal budget
- Target weight, desired rate of change, and target date when relevant

About you collects Birthday in a full-width compact day/month/year wheel below
the name, followed by Female/Male radio choices for Gender. The birthday wheel
shows three fully visible rows in an approximately 132px viewport, with the selected
date centered. Column headers are hidden visually while retaining accessible names;
extra space sits below the Birthday label and calculated age appears underneath.
New onboarding starts without a selected date and
requires a valid birthday giving a completed age of 18–100. The read-only age
updates on date changes, local midnight and app resume. A February 29 birthday
advances on March 1 in non-leap years. Changing month/year clears an impossible
selected day and requests a valid day. Partial dates survive draft recovery;
legacy age-only drafts retain their other answers but require a birthday.
Review shows the birthday and calculated age.

Settings → Edit uses this same flow. Existing age-only profiles retain their
saved age with “Birthday not set”; no birthday is inferred. Birthdays belong to
the owner's private profile and account export, never shared-group member data,
planning fingerprints or AI/provider inputs. Numeric age remains the snapshot
from the last confirmed profile/target update. Birthday rollovers update current
age presentation without changing saved targets, plans or history. Name-only
and unit-only edits preserve those versions. An explicit change to calculation
or plan inputs uses the current derived age and existing future versioning;
new target assumptions record the age used and its local reference date.

Before showing automated calorie, macro, or personalized progression targets,
the user must answer a brief health screen on the final Review step. About you
collects height and current weight with stacked compact rulers: swipe left to
increase, swipe right to decrease, use the keyboard, or tap a value to type.
Both units support 0.1 increments; empty starting positions are not answers.
Unit switching retains the original measurement behind the rounded display.
The supported ranges remain 120–230 cm and 35–300 kg (or their imperial equivalents).

Review requires an explicit checkbox confirming adult eligibility, none of the
listed unsupported situations, and understanding that estimates do not replace
care. “These situations apply to me / I’m unsure” instead selects manual logging
without automated targets. Until a choice is made, target previews are hidden
and saving is disabled. The choices remain editable and survive draft recovery
and failed saves; legacy drafts require the new acknowledgement. Store only `eligible`, `unsupported`,
or `not_answered` plus the screening policy version; do not store a sensitive
free-text reason. Unsupported or unanswered screening blocks automated target
creation while preserving the user’s inputs for manual logging or later review.

The initial onboarding path should not require every optional preference. A user
must be able to reach the first plan in under five minutes, then complete or
edit the remaining profile fields from Settings.

Across all five onboarding steps and screen sizes, the form uses one top-aligned,
content-sized card between a persistent step heading and bottom navigation.
The card grows with conditional fields and notices up to the available height;
shorter steps leave the page background below the card. Long content,
recovery notices and errors scroll inside the card while Back/Continue and final
save actions remain in the bottom area. Keyboard changes resize the visible
frame; large-text and short-screen layouts keep every control reachable.
Changing steps resets the card scroll and focuses the heading. Validation and
save failures reveal and focus the relevant alert without losing answers.

Display calculated values as estimates, not medical measurements:

- BMR
- BMI
- Estimated TDEE
- Daily calorie target or range
- Protein, carbohydrate, and fat targets

Users must be able to edit profile data and recalculate targets at any time.
Name and display-unit edits update the profile without creating a new target or
plan version; body, goal, training, and nutrition-preference edits create only
the affected future artifacts and preserve historical assumptions.

### Health and Calculation Safety

Health calculations are estimates for supported adults and are not medical,
dietary, or exercise care. The implementation must use one documented BMR
formula, one documented activity-factor table, and versioned calculation
assumptions. It must not silently change formulas or clamp invalid inputs.

- Validate age, height, weight, units, and target ranges at the input boundary.
- Reject unsupported or invalid values with an actionable message instead of generating a target.
- Do not generate automated calorie, macro, or personalized progression targets for minors, pregnancy or postpartum situations, eating-disorder recovery, or conditions requiring individualized professional care.
- BMI is informational only, is optional where appropriate, and must not be the sole basis for a goal or target.
- Display calorie and macro results as estimates or ranges with their assumptions, source, effective date, and disclaimer.
- If shown on Home, workout energy is a rough estimate for supported adult
  profiles only. Estimate completed sessions from recorded elapsed time and
  current profile weight, using moderate calisthenics at 3.8 MET from the
  [2024 Adult Compendium](https://pacompendium.com/conditioning-exercise/);
  its standard MET convention is roughly 1 kcal/kg/hour and is not a precise
  individual measurement. Cap elapsed time at planned or typical session
  duration. Label the result approximate, note that elapsed time may include
  rests or pauses and personal effort varies, and never use it as a meal
  allowance or target.
- Warn when a requested rate or target is unusually aggressive, require explicit confirmation, and never present it as recommended care.
- Preserve the calculation and target version that was used for historical plans and summaries.
- The current policy identifier is `calicoach-health-v1`. Raw estimates below
  the supported safety floor return an unsupported outcome; the app never
  silently substitutes a 1,200-kcal value.

### 2. Goals and Targets

Support one primary goal at a time:

- Lose weight
- Maintain weight
- Gain weight
- Build strength or skills
- Improve consistency

Allow the user to set:

- Target weight, when relevant
- Desired rate of change, when relevant
- Target date, when relevant
- Weekly workout target
- Daily calorie and macro targets
- Optional skill targets, such as a pull-up or handstand

Show a warning when a selected target appears unusually aggressive. Never present
the app as a substitute for medical or dietary care.

### 3. Exercise Library

Start with a curated, static catalog rather than a user-generated marketplace.
Each exercise should include:

- Name and description
- Movement category and primary muscles
- Difficulty level
- Required equipment
- Reps, hold time, or duration type
- Illustration asset from `@bryllim/workout-guide`
- Accessible illustration description
- Short instructions or optional reference video URL
- Easier regressions
- Harder progressions
- Basic safety guidance

Exercise illustrations are bundled with the client through
`@bryllim/workout-guide` and are available without a network request. Reference
videos are supplemental, may require connectivity, and must never be the only
way to understand an exercise. Do not add unlicensed or scraped exercise media.

The first catalog should cover the movements needed for a balanced routine:

- Push
- Pull
- Squat
- Hinge
- Core
- Mobility and warm-up

### 4. Weekly Workout Plan

Generate a weekly plan using deterministic rules and the profile inputs. AI is
not required to choose exercises or calculate progression in the MVP.

MVP-3 offers Calisthenics and Pilates foundations in onboarding and Workouts.
Pilates uses approved mat movements, breathing, warm-up, rest, cooldown, and
gentler doses on consecutive days. Beginner prescriptions exclude movements
above the beginner catalog difficulty. Pilates has no automatic calisthenics
progression suggestions or calisthenics energy estimate.

Users can also create reusable routines at `/workouts/custom` from catalog
exercises or named text-only movements. Catalog choices respect equipment and
experience; all routines are checked against available workout time. Routines
retain versioned prescriptions; sessions copy the prescription at start and
store actual reps/holds, sets, RPE, notes, and completed/modified/skipped work
separately. Pause/resume and partial completion are supported. Finished sessions
cannot be overwritten by routine edits. User movements never progress
automatically. Custom session history is available on the routines page and in
account export; weekly planned-workout statistics remain specific to the weekly
prescription.

Each workout should contain:

- Warm-up
- Exercises in order
- Sets and reps, hold times, or durations
- Rest guidance
- Suggested regression or progression
- Cooldown or mobility work
- Expected duration

The plan must account for available equipment, training days, experience, and
workout duration.

Basic progressive overload rules:

- Record difficulty using a 1-10 RPE scale when the user can provide it.
- A qualifying session completes all prescribed work without a safety concern and
  has an RPE of 7 or lower. If RPE is not recorded, the user must explicitly mark
  the work as manageable for it to qualify.
- After two consecutive qualifying exposures to the same exercise variant,
  increase one progression variable by one catalog-defined step in the next
  applicable workout.
- RPE 8, partial completion, a modification, or a skipped exercise retains the
  current level. Two consecutive non-qualifying exposures may suggest the
  catalog-defined regression.
- RPE 9-10, reported pain, or a safety concern must never trigger progression;
  show a recovery or regression suggestion instead.
- Increase only one variable at a time and remain within the catalog-defined
  bounds for reps, hold time, sets, load, and exercise difficulty.
- Rest days and days with no scheduled workout are not failed sessions.
- Allow the user to override the suggested progression. The override remains in
  effect until the user changes or removes it.

The same profile, goal, plan version, recorded performance, and user overrides
must produce the same generated result. A plan edit or regeneration creates a
new future plan version and never changes completed history.

### 5. Workout Execution and Logging

Provide a focused session view that lets the user:

- Start, pause, and finish a workout
- See the current exercise and rest guidance
- Log actual reps, hold time, duration, and load if used
- Mark an exercise complete, skipped, or modified
- Substitute an exercise
- Record difficulty or RPE
- Add a note

Save the planned value and actual value separately. Completion history must not
be overwritten when the plan changes later.

### 6. Weekly Meal Plan

Generate an editable weekly meal plan using the active target version, dietary
pattern, food preferences, allergies and exclusions, cooking time, meal budget,
and available saved meals or recipes. AI is not required to choose meals or
calculate nutrition for the plan.

Low-carb (130 g **total** carbohydrate/day) and Keto-style (50 g/day),
including vegetarian/vegan combinations, remain saved preferences and target inputs.
Generate plan now treats these as advisory thresholds. Cooking time, eating style,
allergies/avoided foods and nutrition uncertainty produce review warnings instead
of excluding recipes or shrinking portions. Numeric nutrition must remain usable.
Historical enforced plans retain their original validation; new acknowledged
Generate versions use advisory_v1. Estimates do not establish dietary suitability,
allergy safety or ketosis. Editing future plans never rewrites logged food.

Each planned meal should contain:

- Local calendar date and meal slot
- Stable slot key and order within the date/slot, so multiple snacks or added
  meals remain independently editable
- Referenced food, saved meal, or recipe
- Planned serving quantity and unit
- Expected calories and macros calculated from trusted nutrition records
- Source, assumptions, confidence, and the target version used

Users must be able to replace a planned meal, change its serving, skip it, or
add a meal. These changes create a new future meal-plan version or snapshot and
must not alter previously logged nutrition.

### 7. Nutrition and Meal Logging

Support these input methods in the MVP:

- Search and select a food
- Enter a custom food manually
- Log a planned meal
- Add a saved meal or recipe
- Enter a meal using plain text

The Nutrition day view has Breakfast, Lunch, Dinner, and Snack groups with
multiple planned and Eaten rows. Empty slots retain their headings and Add meal
icons without a “Nothing planned or logged” placeholder. Planned nutrition uses
saved prescription values; Eaten nutrition retains historical saved values.

Home uses the selected Card A: a pastel Today's meals card with its local-date
pill at the right, the calorie ring on the left, and Protein, Carbs and Fat bars
stacked vertically on the right, centered against the circle itself, without a
separate summary background. Home shows no caption or meal-count line beneath
the circle; its inner value/unit and accessible calorie summary remain. Nutrition
retains its ring captions. The four
meal-slot previews follow in one rounded soft-white list, with no gaps between
slots and three subtle dividers. Meal entries span their full slot width with
square edges and adjacent dividers. They use compact thumbnails and plain
approximate-calorie text below each name. Logged names and calorie lines share
one 44px-minimum link; the name alone does not reserve extra height. Unavailable
and partial calories remain explicit. Home has no macro pills or pill scroller.
Recorded calories use historical nutrition; plans use saved portion values.
Home and Nutrition both use transparent 44px meal-slot plus buttons
with slot-specific tooltips, visible keyboard focus and subtle hover feedback.
The ring and macros describe recorded intake only. Unknown intake stays unknown;
“No meals logged yet” is removed. Slot totals summarize displayed portions, count
linked plans/logs once and explicitly label incomplete nutrition. Active plans
and actual entries appear together. Logged entries use a mint checkmark button
to undo that recorded meal immediately. A linked planned meal becomes pending
again; an independent log disappears. Grouped recipes undo all their recorded
ingredients together. The action keeps its retry identity and retains saved
intake on failure. Meal names open Nutrition for read-only details and entry actions. Legacy skipped
entries are excluded from Home.

Home's lavender Workouts card combines weekly progress with today's prescribed
workout, using a 116px ring beside completed/scheduled counts and estimated weekly
energy. Its compact lower section retains the prescription and progression copy.
Start/Resume opens the existing logger; completed workouts and calendar access open
Workouts without creating another session. Rest days remain explicit.

Home workout and step metrics use compact horizontal label/value rows, with
a natural 20px line height and consistent 4px gap at the base font size. Values
with explanations do not reserve extra height. Wrapping alone may enlarge a row. Completed
and Scheduled omit redundant weekly suffixes; Est. kcal retains approximate
values/ranges. Steps displays 0 without a target or 0 / target when unlogged,
with an unknown ring and an accessible placeholder explanation. Missing walking
time/energy stays a dash with accessible and hover/focus reasons, never a fabricated
zero. Recorded zero remains distinct. Weekly ring and list context stays visible.

Home's Steps card uses the same ring-left/metrics-right composition and a compact
horizontal This week selector ordered by the saved week start. It defaults to
today; selecting any of the seven weekday/date tiles updates the ring, steps,
walking time, energy estimate and header date without saving data. Today's tile
is labeled Today independently of the dark selected state. Full dates, visible
focus, aria-pressed and one polite status make selection accessible. Tiles grow
with text, retain 44px minimum targets and native horizontal scrolling/scrollbars;
automatic selection visibility never scrolls the page vertically.
Selection is local to this mounted Home card, independent of Nutrition. The week
remains anchored to the real current day, with no other-week navigation. A changed
week retains an in-range selection or resets to today. Past/today missing entries
keep an explained numeric placeholder and unknown ring; saved zero stays distinct.
Future selections show Upcoming with an unknown ring and dash values, and cannot
open logging. Current saved targets/profile assumptions apply to selected dates.
One header Add/Edit icon beside the selected date opens the fixed-date steps modal.
The shared Activity editor owns steps, optional
walking minutes, source/estimate context, revision conflicts and retry. Home and
Activity reuse account/date drafts; cancellation preserves them, and successful
save/removal drains writes before clearing that date. Pending operations lock
inputs and dismissal. Successful modal actions refresh the selected overview and
return focus to the header action, falling back to its selected date tile. An open
editor retains its original date even when current-week bounds change.
Both cards follow meals on mobile and stack beside it on desktop.

Both pages use the same search-first Add meal modal (selected Modal A), bound to
the originating date and slot. Search food/recipes or describe a meal, select a
result and adjust its portion inline. Saved recipes, local foods and explicitly
selected USDA results offer Log meal immediately as the primary action and Add
to plan as the secondary action. There is no intermediate Review meal screen.
Change selection restores matches and retains the query; modal Cancel dismisses.
Enter manually and AI description/ingredient review retain their existing review
requirements. Existing
provider matching, AI review, source labels, uncertainty and numeric validation
remain in effect. Account/date/slot drafts are shared across routes, survive
method changes and dismissal, and are cleared only after confirmed success and
queued draft writes have stopped. Escape/close returns focus to the slot action;
saving locks dismissal and competing controls. Failures retain input for retry.

Pending planned entries offer a 44px check icon that immediately logs the saved
portion, and an X that opens Remove planned meal? with Cancel initially focused.
Removal versions only the owner's selected entry and reconciles personal/shared
groceries, including removal of the last shared entry. It preserves old versions,
other members' assignments, saved generation summaries and actual history.
A linked logged entry cannot be removed through this action. The one-tap log
intent rejects a second linked log even with a different retry key; deliberately
reviewed legacy additional portions retain their existing contract. Unresolved
nutrition explains why logging is disabled rather than disappearing from the
plan. Nutrition offers a restore icon for legacy skipped rows; unresolved entries
can be removed and re-added with available nutrition. Linked Eaten rows retain
an undo checkmark followed by an X Delete action; removing
the last linked log restores its plan row.

Independent logs do not consume a plan item. Older logs are linked only when a
same-date, same-slot food or meal reference yields one clear pair; ambiguous
history remains unlinked. Unresolved plans explain why logging is disabled
until replaced with a valid entry. Eaten entries retain undo and X delete controls,
including grouped meals and entries without a plan. Planned and Eaten rows show
a stretched recipe image or the existing generic fallback at the left, a wrapping name
and single-line horizontally scrolling nutrition strip in the center, and actions
at the middle right at every viewport. Summary and actions remain vertically
centered. The image reclaims the entry’s previous left padding without narrowing
the text or control columns, stretches within fixed 10px left, top and bottom margins with centered cover cropping,
and retains square mobile edges and the row’s left corner rounding on larger
screens. Text and controls determine row height; focus and tooltips remain unclipped. A serving-only line beneath the name omits the meal slot:
planned servings, saved grouped recipeServings, or standalone food servings.
Missing or invalid grouped counts say “Servings not recorded” without inferring
a count from the current recipe or ingredients. Main Planned entry pills display
whole numbers without an approximate prefix; saved values and calculations keep
their precision. Eaten estimate formatting and uncertainty cues remain unchanged.
Visible Planned/Eaten/skipped captions and routine source captions are omitted,
including planned recipe sources and standalone foods’ “your entry” and
source/preparation captions. Accessible row labels retain status and meal names;
action names and tooltips stay descriptive. Meaningful estimate ranges,
estimated-entry confidence and unavailable-nutrition warnings remain visible.
Source, preparation and assumption data remain saved and available in existing details. Their names open read-only details,
with no inline ingredient expansion. Planned and Eaten recipe-backed entries
open the linked recipe overview without an editing action; the Recipes section
retains recipe editing. Missing-recipe groups and standalone foods show a
read-only recorded-details modal with saved portions, nutrition, ingredient
sources, preparation, confidence and assumptions. Missing information is labeled;
no recipe or cooking instructions are fabricated from a log. Recipe nutrition
does not replace or recalculate the logged portion. Closing returns focus to
the triggering summary. Nutrition removes entry Edit controls and inline correction
access at every viewport, without adding editing to details. Users remove and re-add
an entry to change it; recipe-library editing remains available.
Closing or changing days leaves recoverable per-date, per-slot drafts. Meal-entry planning requires a selected meal slot and a positive serving
quantity, defaulting to one serving. It reviews the selected day's portion before
adding a prescription without recording intake. A failed save retains that
choice and the same retry identity; cancellation returns focus to the meal-entry action.
Direct logging remains available in meal-entry reviews and planned rows.

For each food or meal, store:

- Serving quantity and unit
- Calories
- Protein
- Carbohydrates
- Fat
- Optional fiber and other nutrition fields
- Whether the values are estimated or user-provided
- Nutrition data source and source version
- Raw, cooked, or other preparation basis when relevant
- Assumptions and confidence for estimated values

Show daily totals compared with the user's targets. Include meals and snacks,
with an easy way to remove and re-add an entry when its saved portion needs to change. Missing or partially logged
meals must be labeled clearly and must not be represented as zero intake.

The Nutrition summary defaults to Eaten and offers a Planned / Eaten switch.
Both modes use the selected local date; the switch does not change the meal
groups or save a preference. Previous week, Next week and Today support past
and future dates, preserving the selected weekday when moving by a week.
Weekly reads return complete Eaten history and the latest saved prescription
for that week, independently of the compact application's history limit.
The switch sits in the upper-right navigation actions. Today sits between the
Previous week and Next week buttons. Each day shows weekday, date and abbreviated
month; full dates/years and the week range remain available to assistive technology.
The Eaten summary says “No meals eaten”, “1 meal eaten” or “N meals eaten,” counting each grouped
recipe once and each standalone food row once on the selected date, independent
of ingredient count, portion size, or meal slot. “No meals eaten” is an entry count,
not a claim of zero intake. Logging uncertainty remains in the ring and help.
Unlogged Eaten summaries show empty macro tracks when positive targets exist,
retaining “Not logged” labels and no colored fill. The empty count reads
“No meals eaten”. Missing targets and partial nutrition remain unavailable or
explicitly incomplete; empty tracks never imply recorded zero intake.
Both modes share the same date/status, remaining-calorie ring and macro layout.
Planned remaining calories describe room in the estimated plan target, not food
already eaten. Incomplete planned calories leave the remaining ring unavailable.
Eaten rows expose a mint Undo meal log checkmark and a soft X Delete button;
there is no Edit or Log again action. The X reuses Home’s icon and button style
while retaining immediate eaten deletion; planned X removal still confirms. The checkmark reuses Home's immediate undo behavior for grouped
meals and standalone foods. Grouped undo removes its recorded ingredients together;
independent logs disappear and the last linked log restores its pending plan.
Failures preserve the log and offer retry with the same intent identity. Successful
undo refreshes the displayed week and returns focus to the slot's Add meal action.
The existing correction mutation contract, used outside these Nutrition row controls,
changes the existing entry rather than adding another intake record. Saved-recipe
history opens a single Recipe servings field (including positive fractions) and
previews nutrition from that entry's saved snapshots. New logs retain their actual
recipe portion separately from ingredient food units. Corrections scale all saved
child snapshots atomically, preserving source-provided macros, recipe/plan state,
grouping and ingredient identities. Later recipe or catalog edits do not change
the correction's nutrition basis. Older entries recover the portion only from a
complete proportional ingredient match or a canonical supplied-macro serving;
otherwise the owner must confirm Previously logged recipe servings. No historical
backfill occurs. Failed saves retain input and their retry identity; stale entries
require review of refreshed history. AI-assisted grouped entries retain their
ingredient correction workflow, and standalone foods retain individual editing.

Planned totals include the full active prescription, including meals already
logged, and exclude skipped items. Stored portion nutrition is summed once;
current recipe contents and Eaten entries do not recalculate it. Calories use
whole numbers and macros at most one decimal. Missing nutrition is tracked per
metric: show known subtotals as Partial total with an affected-meal count, or
Unavailable when nothing is known. Incomplete metrics do not display complete
target progress. No plan displays “No meals planned.”; an entirely skipped
day displays “No active meals planned.” Targets are the eligible version
effective on the selected date; without one, available totals remain visible.

Adding, editing, skipping, restoring and linked logging use the selected
week's authoritative plan and grocery versions. Editing appends a version for
that week and preserves unchanged rows' saved nutrition. Only newly added or
explicitly changed content/portions are recalculated. Matching-week groceries
retain checked items and quantity overrides; other weeks, workout plans,
profile inputs and saved Eaten history are unaffected. An empty week requires
an eligible target effective on the selected date before planning. Failed reads
are distinct from empty weeks, offer Retry and disable planning until refreshed.
Pending saves disable date navigation; failures preserve review input and drafts.
Editing an older week does not replace the current calendar week's plan elsewhere.

Nutrition calculations must use canonical metric quantities internally and
provide validated conversions for supported household units. Raw/cooked status,
serving assumptions, database source, and confidence must remain visible when
they affect the estimate. Unmatched or ambiguous foods require user correction
or an explicitly uncertain custom entry; they must not receive false precision.

The MVP must select and document one trusted, versioned nutrition database
before production use. Do not silently combine records from different sources.
Every catalog or matched food record must retain its source and source version.
The nutrition contract must define the canonical gram or milliliter basis,
supported household-unit conversions, branded-food behavior, raw/cooked rules,
restaurant and mixed-dish uncertainty, and the fallback when no trusted match
exists. User-provided values must remain distinguishable from catalog estimates.

The current predefined recipe catalog contains Creamy Lemon Chicken
(Easy, 30 minutes, two servings), Korean Beef Bowl (Easy, four servings,
cooking time not supplied), Sticky Teriyaki Chicken (Easy, 30 minutes, four
servings; Lunch/Dinner) and Chicken Burrito Protein Boxes (Easy, 20 minutes,
four servings; Breakfast/Lunch). All predefined recipes require measured
ingredients, calories/protein/carbohydrate/fat, a generated recipe
image, and visible serving/preparation assumptions. This recipe uses 400 g raw
boneless skin-on chicken thighs, 30 g butter, 300 ml whole milk (approximately
309 g), 8 g flour, 47 g lemon juice and 21 g honey. Its per-serving estimate is
approximately 695 kcal, 39 g protein, 21 g carbohydrate and 50 g fat; all sauce
and rendered fat are counted, unmeasured seasonings and sides are excluded.
Ingredients use separately identified USDA SR Legacy records for nutrition.
Cooking measurements retain the original 25–30 g butter range, tablespoon units,
300 ml milk, juice of one lemon, and all four seasonings to taste. The upper
butter value remains the calculation basis. The supplied TikTok reference stays
in Details; Instructions contains the preparation steps, including honey.

Korean Beef Bowl preserves the supplied macros per serving: approximately
560 kcal, 45 g protein, 58 g carbohydrate and 16 g fat. When recipe macros are
provided, use them without estimating replacements from the ingredients. Store
them separately as source-provided recipe nutrition and scale them by actual
servings for logging. Ingredient records and raw/uncooked quantities remain
available for grocery calculations. Optional ginger is included in the grocery
quantities; garnish weights are explicit assumptions (3 g sesame seeds, 15 g
spring onion). Source-provided nutrition remains visible in the overview and
editable in a personal version; ingredient edits do not silently recalculate it.
Existing saved intake is never recalculated. Unverified provided macros cannot
establish compliance with a strict carbohydrate-limited plan.

The two chicken meal-prep recipes explicitly use ingredient-calculated estimates,
as requested, rather than their quoted source macros. Sticky Teriyaki Chicken is
approximately 449 kcal / 40 g protein / 58 g carbs / 4 g fat per serving; Chicken
Burrito Protein Boxes is approximately 327 kcal / 41 g protein / 29 g carbs /
6 g fat. Details retains the supplied 520/48/60/9 and 480/50/35/9 comparisons,
original references, and calculation assumptions. Chicken is raw, skinless and
boneless. USDA SR Legacy supplies the quantified foods; Foundation FDC 2644285
supplies drained/rinsed black beans. Closest proxies are uncooked long-grain rice
for jasmine, generic ready-to-serve teriyaki, generic raw onion for red onion and
ordinary paprika for smoked paprika. Teriyaki is 1.2 g/ml, based on 18 g per
15 ml tablespoon. The confirmed tins are 240 g drained beans / 285 g drained
sweetcorn; household assumptions are 119 g red pepper, 186 g yellow pepper and
55 g half-onion. Unmeasured garnishes, unspecified oil and optional extra sauce
are excluded from nutrition and groceries, but unmeasured allergen names still
restrict generation. New raw chicken is excluded from vegetarian/vegan plans;
relative budget class 7 matches the existing chicken staple recipes. Existing
recipe definitions, personal overrides, plans and recorded nutrition are retained.

The eight earlier predefined recipes are retired, retaining their original
identities, ingredients, plans and saved nutrition history. Personal recipes are
unaffected. New plans can select the replacement for lunch/dinner when compatible
with restrictions and cooking time; breakfast displays an empty slot unless an
eligible personal recipe is available. The app must not substitute chicken into
vegetarian/vegan plans or bypass milk/wheat restrictions.

### Saved recipes in daily meal entry

The existing Search or describe editor searches active Saved meals locally as
recipes, above its Foods matches. Archived recipes and catalog originals hidden
by account preferences are excluded; personal replacements remain searchable.
Exact names, partial names, plurals and close matches share food-search ranking,
with up to six recipe suggestions. Neither searching nor selecting sends a
provider request; USDA and DeepSeek remain explicit actions, and a matching
recipe suppresses the no-match analysis suggestion.

Selecting opens the first portion panel for the selected date and meal slot,
focuses a one-serving input, and accepts positive fractional portions. Log meal
creates one independent grouped Eaten entry. Add to plan references the existing
recipe through atomic planning, retaining structural and goal checks. The direct
selection panel shows personal cooking-time, diet, avoided-food/allergy, nutrition
source and uncertainty warnings. Foods omit recipe cooking-time warnings. Daily
carbohydrate assessment includes retained plans and actual intake, deduplicates
linked logs, and explicitly explains incomplete totals. Add to plan acknowledges
the current visible assessment without another checkbox or screen; preference
conflicts alone do not disable it.
Neither logging nor preview changes the recipe's whole yield or consumes an
existing planned meal. Supplied per-serving macros stay authoritative: half a
Korean Beef Bowl is 280 kcal / 22.5g protein / 29g carbs / 8g fat. Ingredient-based
portions use the same scaled quantities and rounding as the existing logger.

Recipe and food portion selection are mutually exclusive. A selected match hides
search controls, all results, entry tabs and unrelated description review; the
quantity/servings field receives focus. Pending saves disable portion controls
and the surrounding meal-group entry buttons. Change selection returns focus
to search and retains query and description-review inputs. Account/date/slot
recovery retains recipe identity, reviewed revision/contents, servings text and
submission identity. Failed saves retain the review and retry the same intent;
changing the recipe or portion creates a new intent. Restored selections resolve
against current recipes. Changed content requires an explicit renewed review;
archived/unavailable recipes and missing or invalid ingredients block submission
rather than producing partial nutrition. Only confirmed success clears the draft.

Supplied recipe macros are also authoritative for new planned prescriptions and
explicit plan edits. The server scales all four stored per-serving values by the
planned portion, records source-provided provenance and recipe revision, and
leaves fiber unknown when no fiber was supplied. These values do not become
trusted catalog nutrition merely because ingredient records are trusted;
historical enforced carb-limited versions still require verified catalog values.
New advisory Generate versions and acknowledged direct manual additions permit
usable supplied nutrition with uncertainty warnings. Recipes without supplied
macros and food-only plans retain their existing calculation paths. The forward
correction does not backfill existing prescriptions or recalculate eaten history;
explicitly saving an edited plan creates a corrected new version while retaining
the previous version. The October 13 migration is deployed to the linked database
with 70 matching history entries; see SUPABASE_SETUP.md section 13 for that rollout's verification evidence.

### 8. AI-Assisted Nutrition Estimation

The MVP-1 AI feature uses DeepSeek `deepseek-flash` to extract reviewable meals
from the unified “Search or describe a meal” input. It
must not claim to identify exact nutrition from photos.

Example input:

> Two eggs, two slices of whole wheat toast with butter, and a banana.

Implementation flow:

1. Send the user's text to a protected Supabase Edge Function or other
   server-side AI endpoint after an explicit user action.
2. Have the model extract food names, quantities, units, preparation, and
   uncertainties into validated structured JSON.
3. Match each stated ingredient against the local catalog and protected,
   on-demand USDA FoodData Central search.
4. Calculate macros from matched catalog records. If no trusted match exists,
   the user may explicitly request a separate DeepSeek estimate for selected
   unresolved ingredients; it returns only a low-confidence low/base/high range.
5. Show matches, hidden-ingredient questions, assumptions, confidence, source,
   preparation basis, and serving sizes for confirmation.
6. Let the user correct the food or portion before one atomic confirmation.
   A confirmed composite meal creates one reusable recipe and one grouped
   history entry with read-only details; later recipe editing does not rewrite history.

The AI endpoint must never contain provider secrets in the Next.js browser
bundle or any `NEXT_PUBLIC_*` variable. Extraction and estimate endpoints only
create reviewable candidates; they must not save a nutrition entry or mutate
user data. A separate confirmed mutation persists the reviewed result. AI
estimates remain `estimated: true`, `confidence: low`, `valueSource:
ai_estimate`, and retain a complete low/base/high range.

The UI should call out uncertainty for foods with hidden ingredients, such as
restaurant meals, sauces, cooking oil, and mixed dishes. Do not display false
precision for estimates.

Guided meal-photo logging is implemented behind default-off client and server
release gates. Inside Home/Nutrition Add meal, Take or upload photo opens capture,
retake, upload and optional dish-note controls. Estimate meal explicitly sends
one normalized photo and note to DeepSeek. Opening the camera or selecting a
file never sends it. The first result is a rough calorie/protein/carbohydrate/fat
preview, before clarification questions. The model suggests foods and rough
low/base/high gram or piece quantities; trusted records and deterministic code
calculate nutrition. Unknown amounts, units or matches remain unresolved, and
subtotals are labeled Partial estimate. Hidden ingredients are excluded until
selected. Unclear/no-food results offer retake and manual recovery.

Review meal opens the shared editable review. Users confirm each included photo
food, amount and preparation, correct assumptions, add missing ingredients (up
to ten), and explicitly Log meal or Add to plan. Ingredient edits invalidate that
ingredient's confirmation. Original photo bounds apply only while its suggested
amount/unit is unchanged. Corrected amounts replace those bounds. Photo-derived
values remain low confidence even when the nutrition source is trusted. Matched
photo portions use the existing ai_estimate food/range persistence contract:
the inferred portion is estimated, not the catalog nutrients. Catalog record and
version are retained in assumptions and recipe nutrition notes. Planning uses
the existing explicit advisory review contract and preserves estimated
provenance. Unmatched items can use manual values or explicit AI estimates.

Images remain transient. Normalize orientation, remove original metadata, resize
to a 1,600-pixel long edge and JPEG under 2 MB; uploads accept JPEG/PNG/WebP under
10 MB. Release photos after extraction or dismissal; stop camera tracks after
capture, backgrounding, dismissal or unmount. Drafts contain structured review
data and stable retry identities, never images. Failed analysis keeps the image
in memory for retry; reloading requires a new capture/upload.

Both NEXT_PUBLIC_NUTRITION_PHOTO_ENABLED and server-only NUTRITION_PHOTO_ENABLED
default false. Before enabling, verify and disclose provider image handling,
test physical iPhone Safari and Android Chrome over HTTPS, and evaluate at least
30 representative weighed meals, including mixed dishes, sauces and
restaurant-style meals. Record recognition, portion and macro error before/after
review, latency and correction effort. Do not claim an unmeasured accuracy rate.
These release checks remain pending. Photo assistance is outside MVP-1 signoff;
V1 has no image gallery, continuous recognition or barcode scanning.

### 9. Custom Meals and Recipes

Users can create a reusable meal or recipe with:

- Name
- Ingredients
- Quantity for each ingredient
- Number of servings
- Optional total preparation, cooking, and serving time in whole minutes
- Editable Easy, Medium, or Hard complexity, defaulting to Medium and required for recipe-authoring saves
- Required multiline instructions when authoring or editing a recipe
- Optional reference link or citation
- Optional recipe cover: default illustration, uploaded image, or HTTPS image URL
- Calculated nutrition per serving

Allow users to create, edit, archive, and log saved meals. Meal duplication is
removed from the available workflows. A social-media URL may be
stored as a reference, but the user should enter or confirm the ingredients in
the MVP.

Create and Edit open the approved Option 1 recipe modal. A centered cover sits
above the tabs, without a normal image caption. Details opens by default for
viewing, creation, editing, reopening, and recovered drafts. Name, Servings,
Time (mins.), Complexity, supplied macros, nutrition, and Reference belong to
Details. Changing tabs never clears input or review. Basic fields share a row when space permits
and wrap in that order on narrow screens or enlarged text. Desktop uses a centered dialog; phones use a full-screen editor
with a persistent header and Cancel/Save footer. The body scrolls while background
interaction and scrolling are blocked. Closing returns focus to its originating
control; Escape dismisses contextual help before the recipe editor. Close,
Cancel, and a direct backdrop click retain the draft, while dismissal is disabled
during saving or uploading a cover. The footer uses Save for creation and Save
changes for editing. Clicking a saved meal opens a read-only overview with the
same cover and tabs, plus Edit for owned and predefined recipes. First saving an
edit to a predefined recipe creates a personal version and hides the original
in that account's Saved meals; later edits target the personal version. Archive
hides a predefined recipe for the current account. Shared catalog data, other
accounts, current planned references and eaten history retain their original
records. Recipes previously created as copies remain ordinary saved recipes.
Canceling an edit returns to the overview and retains
the draft; successful saving returns with refreshed authoritative recipe data.
The editor starts with empty servings and ingredients. Ingredient
search offers saved foods and trusted USDA matches; descriptions use an explicit
AI analysis action followed by review. Possible hidden ingredients remain
excluded until selected, and supported units must resolve without guessed
conversions. Users may add a reusable custom ingredient with a labeled serving,
gram basis, preparation, category, and user-provided nutrition. Recipe ingredient
selectors offer g, kg, mg, oz, lb, ml, L, tsp, tbsp, cups and pc/pcs. Legacy source units
remain internal conversion inputs. Piece counts require a canonical piece basis or an explicit serving weight;
missing conversions remain unresolved in review. Pending foods and the recipe
save together. AI-only macro estimates cannot be saved through recipe
authoring. Valid ingredient/quantity/serving changes update per-serving nutrition
pills immediately; incomplete input shows guidance rather than a partial total.
Change image offers upload, HTTPS URL entry and Reset to default. The former
built-in image gallery is removed; previously saved illustration IDs still render.
Reset returns to the cartoon chicken, vegetables and rice cover.
Recipe Details requires one or more “Use this recipe for” assignments: Breakfast,
Lunch, Dinner and Snack. These persist independently of cover artwork. The two
original catalog recipes default to Lunch and Dinner; existing personal recipes
remain unassigned until edited, and can still be added manually.
References accept plain text or a complete HTTP(S) URL; no URL import occurs.
Existing recipes remain loggable without instructions; the authoring editor
requires instructions before saving changes. Instructions and references appear
in their respective overview/editor tabs and account export. Optional time
describes the whole recipe and appears as “X mins” in Details. New time fields start blank; blank remains unknown,
while explicit zero is retained. Negative, fractional, invalid, and out-of-range
time values prevent saving. Time is direct entry with a clock icon and no
adjustment controls; it does not change nutrition or the profile cooking-time
preference. Closing or a
failed save retains the full recipe draft; explicit discard resets it.

### Recipe-wide nutrition and optional conversions

Create starts with Recipe-wide macros; existing recipes retain their method.
Details offers Calculate from ingredients as the alternative. Recipe-wide mode
requires explicit calories, protein, carbs and fat from a reference (the reference
itself is optional), entered per serving or for the whole recipe. Source values
and their basis persist. Whole-recipe values are divided by yield; per-serving
values stay unchanged when yield changes. Ingredient edits never recalculate
source-provided estimates. Switching methods retains draft rows, links, factors
and macro entries; calculation mode requires every ingredient's nutrition basis.
Recipe cards and meal-entry recipe choices display saved recipe-wide calories per
serving even when cooking ingredients have no food links. The normalized saved
value takes precedence over ingredient calculations and is not divided by yield
again. Explicit zero remains available; invalid or missing usable nutrition stays
unavailable.

In recipe-wide mode, Ingredients starts with Add cooking ingredient. Name and
cooking measurement are sufficient; ingredient nutrition and food search are
optional actions. Add ingredient nutrition opens a serving-and-macros form for
that existing row. Use ingredient nutrition applies only a complete, validated
record, retaining the row identity and authored cooking measurement. Back to
ingredient retains incomplete inputs in the recoverable draft. Unfinished optional
nutrition never blocks recipe saving, is visibly excluded from the save, and never
creates placeholder foods or zero-filled macro records. This applies to both
per-serving and whole-recipe macro entry. Calculate from ingredients retains its
required source/conversion validation.

A cooking row has its own stable identity, name, amount/range or unmeasured text,
unit, preparation note, optional status and optional food link. Recipe-wide rows
need no nutrition source or gram conversion. They save, share, copy, plan, log and
export without placeholder foods or invented serving weights. Existing nutritional
ingredients remain a separate compatibility/calculation representation.

Recipe and personal/shared grocery controls share g, kg, mg, oz, lb, ml, L, tsp,
tbsp, cup/cups and pc/pcs. Internal aliases normalize; counts display 1 pc or 2 pcs.
Verified mass/volume relationships convert automatically. Ingredient-specific
weight conversions preserve explicit/saved/trusted precedence and conflict review.
No density or piece size is inferred from names. An unknown conversion offers
confirmation, explicit replacement measurement, or keeping the original. In
recipe-wide mode an unfinished optional conversion never blocks saving: the last
committed measurement is saved and the unfinished value is not applied or learned.

Groceries from the new cooking list retain authored units and scale by planned
recipe portions (shared cooking still purchases whole batches). Ranges use the
upper bound, fractional mass/volume amounts remain, and counts round up after
summing. Only identical linked identities and normalized units combine; unlinked
rows from different recipes remain separate. Unmeasured extras remain descriptive
and are not assigned invented shopping quantities. Existing history is unchanged.

The following ingredient-nutrition requirements apply to Calculate from ingredients.

Cooking quantities are separate from nutrition-record servings. Ingredients
edits an amount, range or unmeasured description, unit, optional status and
preparation note. Ranges use their upper amount for ingredient calculations.
Known weight conversions are automatic; unsupported household/count units
require a confirmed ingredient-specific gram weight in Details → Nutrition
basis. An unresolved conversion prevents saving and offers a route to review it.
Nutrition basis includes separately labeled Recipe ingredients and Ingredients
awaiting addition. Both groups support ingredient-specific gram conversions and
explicit nutrition assumptions for unspecified amounts; changes to pending rows
remain in the review draft until Add selected ingredients is chosen. Pending
rows show their inclusion status. Source confirmation alone does not confirm a
volume or piece weight. Review explains each selected ingredient's blocker and
links to the relevant control, including focusing its conversion in Details.
Returning to review focuses the originating ingredient, or Add selected
ingredients when ready. Selected suggestions must be added or deselected before
saving. Addition is explicit, appends each selected row once, retains excluded
suggestions and confirmed factors, and refreshes per-serving nutrition. Closing,
reloading or a failed save preserves the full review and its conversion inputs.
Changing an ingredient unit converts its quantity and both range bounds while
preserving the ingredient weight. Create and Edit share the cooking-unit list above, including suggestions and recovered drafts. Legacy source units remain
convertible internally. Counts normalize to pieces,
and canonical servings become source-backed grams or pieces. The read-only
overview keeps saved units. Exact volume conversion does not establish density;
nutrition still requires trusted or confirmed weight.
Aliases such as `tsp.` and `tablespoons` normalize to the same units. Saved
ingredient conversions take precedence over trusted food serving measures;
related volumes use 5 ml per tsp, 15 ml per tbsp and 240 ml per cup. A labeled
100 ml / 103 g food measure resolves to 1.03 g/ml. Grams and macros alone do not
establish volume or piece weights.

An unavailable unit opens an inline Confirm conversion step in Ingredients.
The original amount remains active until a positive gram weight is confirmed.
Cancel conversion retains the original amount; an excluded unresolved unit stays
source context, never an extra picker option. Unresolved conversions block saving; their target, entered factor and known draft conversion bases
survive closing, reload and reopening. Once confirmed, the target quantity,
unit and every completed alternate conversion persist with the recipe. A successful
recipe save or explicit personal copy also remembers these factors in the owner's
account conversion library; failed saves, unfinished confirmations, excluded
review rows and cancelled recipes teach nothing. Existing owned recipes, including
archived ones, seed the library from their persisted factors. Older discarded
alternates cannot be recovered. Learned personal conversions survive deletion
of their original recipe or food and are included in export and account deletion.
New unit changes reuse matching personal, default and currently accessible group
recipe conversions. Food identity, source revision and preparation must match;
names alone never authorize reuse. Explicit ingredient/draft factors take priority.
One unambiguous saved weight is applied automatically with "Using saved conversion"
and a Review or replace conversion action. Conflicting weights offer labeled
source choices or a manually confirmed value, without choosing by recency. Equivalent
factors use relative tolerance 1e-6 and existing household volume ratios. Group
lookup access ends on departure; already saved personal copies remain personal.
Read failures retain manual confirmation and drafts, and late responses never
replace edited input. Alternate conversions are not written into the shared food catalog.
Saved overviews continue displaying
the authored cooking units without a separate unit switch.

Opening a known predefined recipe with missing cooking metadata silently
refreshes its authoritative snapshot before showing the overview. Loading,
failure, Retry recipe and cancellation are explicit; recoverable authoring
drafts remain intact. Personal recipes without known original metadata retain
their available gram/piece basis.
Changing yield keeps whole-recipe cooking quantities and updates per-serving
calculated nutrition. Supplied recipe macros remain as entered until explicitly
changed or replaced with ingredient calculations.

The complete cooking list includes unmeasured seasonings and garnishes.
Unmeasured seasonings without food records do not contribute nutrition or
generated grocery quantities. Existing explicit garnish-weight assumptions
remain in Nutrition basis. Legacy personal recipes show their known grams or
pieces; the app does not invent original cups or tablespoons. Cooking metadata,
optional notes and confirmed conversions survive saving, draft recovery,
personal catalog replacement, reopening and export. Catalog updates affect
only the two matching originals, preserving personal versions, canonical food
quantities, plan prescriptions, groceries and Eaten snapshots. Only these two
known catalog instruction blocks are split into preparation and nutrition notes;
arbitrary personal instruction text is retained.
The default cover is a generic illustration. A user may choose a still JPEG,
PNG, or WebP up to 5 MB (at most 25 million pixels), or a full HTTPS URL without
credentials. Uploads are private and re-encoded as WebP with metadata removed;
cover selection becomes part of the recipe only after Save succeeds. URL images
load from their external host without a referrer and may become unavailable.
Unavailable covers show the default and offer Retry image. Reset to default
is retained in the recoverable draft, including after reload. Image URLs and
private object paths copy with recipe duplication and appear in account export;
expiring access URLs are never saved. These covers are separate from temporary
meal-analysis images and are not used to infer nutrition.
Recipe yield uses minus/input/plus controls and requires a whole number from
1 to 10,000. Missing assignments and invalid yields link directly to Details,
including in recovered drafts. Existing fractional recipe yields round up while
retaining whole-recipe ingredients and nutrition totals; supplied per-serving
macros scale by old yield / new yield, and recipe revisions advance. Manual
planned portions and recorded intake retain fractional servings. Ingredient
removal follows the unit control.
Switching Search, Describe, and Custom prefills only a blank destination from
the active text field and preserves existing input, nutrition, and review.
Saved-food searches across recipes and logging rank exact phrases, plural-aware
tokens, prefixes, then bounded spelling suggestions labeled “Close match”. Every
query token must match; preparation terms remain distinct. Suggestions require
explicit selection and do not authorize automatic nutrition or unit conversions.

Saved meals use the approved pastel-banner card: cover, name,
personal favorite heart, per-serving calories, whole-recipe yield, total time,
editable complexity, and bottom actions. Calories omit the visible per-serving
suffix but retain accessible labels and contextual help. A mint pie-icon yield
pill is independent of planned portions. Configured card time reads “X mins”;
missing time reads “Not set”; missing
recipe complexity defaults to Medium. Descriptions stay off cards. Planned
serving changes never change per-serving calorie values or whole-recipe yields.
Planned and Eaten displays use compact rows. Unloggable planned rows (including
missing recipes, foods or ingredients) are omitted from the Planned list. A slot
without other visible planned meals or eaten entries shows “Nothing planned or
logged.” and retains Add meal. Loading and failed reads never appear as empty.
Stored prescriptions, actual logs, planned totals and uncertainty indicators,
grocery calculations and generation occupancy are unchanged. Valid food-only and
skipped meals keep their controls, grouping and ordering. Catalog recipes can be
favorited by their stable identity.

Popular means the user's top five non-archived recipes actually eaten during
the last 30 local calendar days, including today. Planned-only meals do not
count. Each grouped eaten record counts once regardless of ingredients or
servings; retries do not add records. Positive counts rank by count, then latest
eaten date, then stable recipe ID. Popular takes badge precedence over Favorite;
the separate filled heart still indicates the user's favorite. Metadata refreshes
after relevant logging/correction/deletion, archival, local-day changes, and
reconnection. Favorites never edit recipes or regenerate plans/groceries.
Failed changes retain the confirmed state with refresh/retry guidance.

Existing recipes with missing complexity are backfilled to Medium, including
archived and predefined records; configured values remain unchanged. New and
legacy restored drafts start at Medium unless a supported choice is present.
Complexity is an editable default, never inferred from time, ingredients, or AI.
Cancellation and failed saving preserve Create/Edit input. Old duplicate drafts
are not reused and remain subject to their existing seven-day expiry.

Recipes cards open from the image or title and place Edit in a white circular
control at the image's lower-right. Archive appears before Cancel in eligible
Edit recipe footers as a 44px square pastel-red icon named Archive recipe.
Archive, Cancel and Save changes stay on one row, with text wrapping inside
buttons at enlarged sizes. The editor footer omits the consequence explanation.
One final confirmation modal names the saved recipe, explains the consequences,
and offers Keep editing and Archive recipe. Cancellation
preserves editor inputs, selected tab and scroll. Archiving targets the saved
record, never an unsaved personal-version ID; invalid edits do not block it.
Failures retain the draft and retry identity, including lost responses. Success
clears the draft, closes editor/confirmation and focuses Create without reopening
the archived overview. Existing plans and logged history remain available.
Create recipe, shared-member recipes and retained copies expose no archive action.
Operational/validation errors, invalid fields and explicit error toasts share
semantic danger tokens; calorie, confidence and ordinary warning colors retain
their existing meanings. Recipes cards have no planning footer; meal-entry reviews and
Generate retain planning. Recipes places Filter recipes before the primary
Plus icon named Create. Planned uses icon-only Overview (CalendarDays, when
connected) and Generate (WandSparkles) actions. Icons retain accessible names,
tooltips, 44px targets, pending restrictions and focus restoration.
Regular and compact recipe resource calorie pills show an approximate number
with “kcal” and no calorie icon; accessible descriptions retain the per-serving
unit and unknown values remain unavailable. Recipes cards use tighter pills
below 640px in a single non-wrapping, horizontally scrollable row with a visually hidden scrollbar. Touch, trackpad and keyboard scrolling remain available. All values
and labels remain available, with keyboard scrolling/focus only when overflow
exists. Desktop, Generate and cooking-overview layouts retain their behavior.
The four meal-slot headers use icon-only Add meal controls with slot-specific
tooltips, the same pending restrictions, recoverable drafts and focus return.
Other nutrition pills and calorie summaries retain their existing units and behavior.
The filter dialog supports name search, favorites, default/my/shared source,
meal time, inclusive 15/30/60-minute limits, and difficulty. It uses pill
controls for Favorites, Source, Meal time and Difficulty, with independent
selections. Cooking-time pills select one inclusive limit or Any time. The name
search remains a text field. Apply commits the draft; Reset
clears the draft, and Cancel/close/Escape discard draft changes. Empty selections
are unrestricted; choices within a group are OR, groups combine with AND. Edited
labels are searchable; source uses identity and ownership. Missing meal times
and cooking times are not guessed, zero-minute time remains valid, and missing
difficulty follows Medium. Applied filters preserve library order and show a
count and Clear filters. Favorites filtering waits for available metadata and
uses explicit retry feedback rather than false empty results. Filters are local
to the current page session. The current implementation provides create, edit,
archive and meal-entry planning, plus replacement, serving, add and skip/reapply
controls for the selected week's planned meal. Plan edits create a new snapshot for that week;
recipe archive is a soft-delete so historical planned meals and nutrition logs
remain resolvable. Recipe saves and active-plan grocery reconciliation use one
authorized transaction. Custom-food persistence, multiple same-slot ordering,
preference/cooking-time/budget-aware generation, and recipe-specific draft
recovery are implemented in the MVP-1 pass. Local, browser, and authorized
remote evidence is tracked in `MVP_Priority_Matrix.md`. Implementation commits
are now included in the merged MVP-3 candidate; the current hosted acceptance
and release-packaging gates are tracked in
[`MVP3_HANDOVER.md`](./MVP3_HANDOVER.md#pending-release-work).

Nutrition's Planned section also offers Generate for the currently selected
account-preferred seven-day week. Users select assigned, active recipes and review a randomized
preview in “Generate plan” before Save plan. The dialog starts with Choose days;
individual date controls retain full dates and years for screen readers, without
a separate week-range line. Generation guidance is available in header help.
Recipe choices are compact cover cards with assigned meals, yield, planned
and remaining servings. Visually hidden native checkboxes keep whole-card
selection accessible by keyboard; selected cards use a dark border and lavender
background without a visible checkbox.
Every displayed active recipe can be selected, and Select all checks all cards.
Selecting an exhausted or structurally invalid recipe does not create another
batch or bypass nutrition validation. Cards end at Remaining, without restriction messages in their
content or checkbox descriptions. The preview's Unused servings section retains
structural reasons and the single final acknowledgment. Select all (primary) and Clear (soft)
sit at the right of Choose recipes and Choose days with ListChecks/ListX icons.
Below 768px these are icon-only controls with accessible labels and 44px minimum
touch targets; from 768px they also show text. Nutrition's Saved meals section is displayed and announced as Recipes;
its Create action uses the soft/light button with a plus icon. The Planned
header's Generate action remains primary with a leading WandSparkles icon.
The grid uses two mobile columns
and at most four desktop columns, reducing columns at enlarged text sizes.
Each occurrence is one serving in an empty date/meal
slot; any planned, skipped or Eaten entry occupies the slot. A recipe's shared
weekly allowance is its whole yield minus active planned servings, including
plans already logged as eaten. Skipped plans do not consume allowance; independent
Eaten records only occupy their slot. Existing entries above the allowance stay
unchanged. Fractional remaining portions are reported but never generated.

Seeded allocation maximizes valid assignments before randomizing among feasible
arrangements, allowing constrained recipes to use their available slots. The
planner enforces structural assignments, occupied/protected meals, valid nutrition,
eligible target dates, calorie checks and batch capacity. Preferences are advisory. It does not create extra
batches. Unused quantities and reasons appear per selected recipe. Every current
preview requires the single final acknowledgment before saving. Opening, selecting and
shuffling do not write durable data.

The account/week-scoped preview survives closing, failed reads and saves. Changes
to recipe revisions, planning settings or week data require a fresh reviewed
preview. Submission freezes navigation and other mutations. The authorized
transaction checks the displayed assignments against current recipes, occupied
slots and allowances, then adds them and reconciles groceries atomically.
Retries cannot duplicate entries. Existing prescriptions, Eaten history, workouts
and other weeks remain unchanged; grocery overrides and checked state survive.

The three specifically reviewed legacy recipes receive assignments through a
guarded data correction: Toast uses Breakfast/Lunch/Snack, Fried Rice uses
Lunch/Dinner, and test11 uses Breakfast/Snack. Only their verified empty settings
are updated; arbitrary personal recipes are never classified automatically.

### 10. Grocery List

Generate a grocery list from selected meals for a selected date range, starting
with one week.

Required behavior:

- Browse previous/next weeks or return to This week. The account-preferred week
  range and year sit beside navigation; there is no date-jump input.
- Load the selected week independently of Nutrition's current-week snapshot.
  Loading and failed reads must not appear as empty lists; Retry retains input.
- Combine duplicate ingredients
- Multiply quantities by planned servings
- Group items by category
- Add custom items
- Edit quantities through an explicit Edit / Save / Cancel flow
- Check items off
- Remove items
- Keep checked state when the list is reopened

Personal and shared lists offer Filter and sort. Users can search by item name,
filter by checked status, select categories, and filter by generated or manually
added origin. Categories stay grouped in their usual order. Within each category,
users can choose list order, A–Z, Z–A, or unchecked first. Each account's applied
view is remembered for the selected week and list on this browser until reset.
Filtering never changes list items, generated quantities, or recorded spending.

Editing a generated item shows its contributing recipes for that week. Recipe
names are read-only, and one item may list several recipes. Shared Grocery shows
the selected week's latest saved generation in a collapsed card below the list header.
Selecting an available recipe opens its current details in a modal on Grocery.

The current grocery list must update after every saved user edit that affects
it, including a planned meal replacement, serving change, recipe ingredient
change, grocery quantity edit, item removal, or custom-item addition. Store the
generated quantity separately from a user-adjusted quantity. Preserve checked
state, explicit quantity overrides, removed items, and custom items when the
list is regenerated; surface changed generated quantities without silently
overwriting user corrections.

Each grocery mutation targets the selected list and checks its revision. The
same ingredient appearing in two weeks must never cause a checkbox, quantity,
or removal action in one week to change the other. Custom-item drafts are scoped
to account and week; older unscoped drafts remain recoverable in the current
week. Adding an extra item to an empty week creates that week's list.
Quantity drafts recover per account/week/item. Plus/minus and typing edit only
the draft; Save confirms through the repository. Nonnegative fractional quantities
up to 1,000,000 are supported. Existing-item steppers appear only during Edit. Minus and Plus sit inside the white quantity field, with the saved unit outside on its right. Both extra-item forms use the same control with their unit selector to its right; the personal form retains its minimum of one, and shared extras allow zero. Blank, invalid or out-of-range input blocks stepping and submission rather than silently replacing the typed value. Cancel discards input. Failures retain drafts;
stale lists require refreshed-state review before retry. Below 768px, quantity
and actions fill a second row; wider rows keep controls beside the name.

Refresh derives requirements from the authoritative latest plan for that
week: each recipe ingredient is multiplied by planned servings divided by recipe
yield; standalone foods are included, skipped entries are excluded, and totals
are combined before rounding to whole grams or rounding pieces up. Unmeasured
seasonings remain excluded; explicit quantified garnish assumptions remain
included. The normal row shows the current shopping quantity without a repeated
generated-quantity line. Items derived from a planned recipe or meal have a
Generated badge; items added through the extra-item form have no origin badge.
Transferred rows use their explicit personal-generated provenance before the
internal custom/preservation flag; changing a quantity does not change origin.
Carried-week and quantity-adjustment notices appear only when applicable. While
editing a Generated item, show "Plan quantity: X unit" when the entered quantity
(or saved quantity if the input is invalid) differs from its generated requirement.
Generated requirements remain stored separately and never overwrite user corrections.

The first version does not need store-specific pricing, inventory tracking, or
online ordering.

The selected week's Total Amount records manually entered grocery spending in
PHP. The top mint card shows a peso amount and an Edit total amount icon. Unset
is ₱— / Not recorded; explicit zero is ₱0.00. Editing opens a labeled decimal
input with a persistent ₱ prefix, Save amount and Cancel. Nonnegative peso
amounts support up to two decimal places and are stored as safe integer centavos;
blank clears the amount. Item quantities do not calculate spending. Refresh,
recipe reconciliation, plan generation and item edits preserve it. An amount-only
week creates a list header without generated items. Amounts are account-backed
and included in account export.
Amount drafts are scoped to account/week and recover after navigation, reload
and failed saves. Cancel discards the draft. A stale list or calendar requires
refresh and explicit review of the latest amount before retry; unchanged network
retries retain their idempotency key. Saved values change only after server
confirmation. Week regrouping carries each active source amount, including zero,
once to the week containing its former start date and records source state and
destination mappings in the transition audit. Reused inactive destination amounts
must not reappear. The carried origin is shown for review; an explicit amount save
clears its review marker without deleting the audit.

### 11. Calendar and Progress

Provide a calendar or history view showing:

- Completed, skipped, and planned workouts
- Complete, partial, and unlogged nutrition days
- Weight entries
- Goal milestones

Provide basic trends for:

- Weight
- Workout completion rate
- Total completed sessions
- Average daily calories
- Average protein

Progress calculations use different completeness rules for workouts and meals:

- Workout completion rate uses scheduled workout occurrences as the denominator.
  Rest days and unscheduled gaps, including an every-other-day schedule, are
  excluded rather than counted as missed workouts.
- Nutrition review includes every calendar day in the selected date range because
  meals are expected daily. A day without saved meals is shown as unlogged or
  incomplete, never as zero intake.
- Calorie and protein averages are labeled with the number of logged days used;
  nutrition completeness is calculated separately across all calendar days.
- Trends must show their date range, data count, and whether values are estimated.
- Weight needs at least two entries for a change or trend line. With one entry,
  show the dated observation and explain that another entry is needed; with no
  entries, show an explicit empty state. Never describe a single entry as a
  0.0 kg change.

Allow users to record weight manually. Progress photos and body measurements
can be added later.

### 12. Settings and Data Controls

Include:

- Unit preference
- Notification preference
- Edit profile and targets
- Reset plan while retaining history
- Delete account data and clear cached browser data
- Export user data as lossless JSON plus a deterministic ZIP containing
  metadata and one CSV per exported entity collection
- Nutrition and health disclaimer

All important screens need loading, empty, error, offline, and retry-friendly
states. Network failures must preserve active drafts and clearly identify
unsaved changes; they must not be shown as completed server mutations.

## P1 Features

### MVP-3 everyday usability (implemented behavior; release gates tracked in the matrix)

- Onboarding groups About you, Movement, Food choices, Your goal, and Review.
  The meal cost preference offers Budget-friendly (`4` relative units), Balanced
  (`7`), or Flexible (no cap). These are relative catalog costs, not prices;
  existing numeric preferences are preserved until changed.
- Final onboarding shows a labeled saving state, prevents duplicate submits,
  retains a recoverable draft on failure, and navigates after a confirmed save.
  An existing account loads its saved data after sign-in in a fresh browser.
- Home offers food, steps, and workout actions in its summary cards, with today's
  local date in a white pill beside the meals-card heading. Meals, progress, and
  steps summaries have no contextual-help buttons. `/activity` stores one
  manual step observation per local date, editable for the past year, with
  optional walking minutes. Zero steps is an observation; a deleted/missing
  entry is unlogged. Failed saves preserve drafts and require an explicit retry.
- Home places meals in the left desktop column, with one Workouts card and
  Steps stacked in the right column. Below 1024px the order is meals,
  workouts, steps, shortcuts. Ring-left/metrics-right summaries remain side by
  side at every width; values wrap at large text without page overflow.
- Home step observations are manual daily totals, not device synchronization.
  Missing observations remain unlogged; their overview's explained 0 count is
  only a display placeholder. Future dates show Upcoming with dash values.
  A saved zero remains a distinct valid observation.
  Walking minutes and rough energy stay visibly separate from workout estimates
  and never change nutrition targets. Date-row plus/edit icons open the shared
  Activity editor in a modal. Missing/zero minutes and unsupported profiles keep
  their explicit explanations. Cancel preserves drafts, pending saves lock
  dismissal, and successful save/removal closes and returns focus to the date.
- Daily step targets are optional, user-chosen profile preferences. Movement
  onboarding starts blank, retains recoverable drafts, allows skipping, and
  includes the choice or "Not set" in Review. `/settings#daily-step-target`
  supports save, change, remove, explicit retry, and deliberate stale-draft
  reapplication. Whole numbers 1–200,000 are the technical range; blank means
  unset, while zero, fractions, non-finite, and out-of-range values are rejected.
  Existing profiles remain unset. Target changes leave plans, nutrition targets,
  and saved step observations unchanged.
- Contextual help reduces persistent descriptions throughout Home, onboarding,
  Settings, Activity, Nutrition, Workouts, Grocery, Progress, and account screens.
  Circled question-mark buttons open grouped explanations through hover,
  keyboard, or touch. Essential labels, values, unknown activity, uncertainty,
  save/conflict/offline states, consent, and exercise safety remain visible.
  Calculation/source and history/version explanations remain accessible in
  help; opening help never saves a form or changes account data.
- Home's daily ring shows a dash with no target or unlogged activity, explicit
  0% for saved zero, proportional progress below target, and a full ring with
  neutral "Target reached" copy at or above target. Only visual fill is clamped;
  actual saved counts stay visible. Target and estimate links open Settings and
  Activity respectively. There are no historical step-percentage charts.
- Rollout status (2026-10-05): the target UI, authenticated RPC, nullable profile
  column, and atomic onboarding/profile persistence are implemented. Local schema
  equivalence was verified before creating the forward migration; clean reset,
  database lint, and all 529 pgTAP assertions passed. Client saves check column
  availability and retain drafts on an unmigrated backend. Following explicit owner
  authorization, the linked database migration was applied on 2026-10-05. All 47
  migration versions match, the final dry run has no pending changes, and the
  deployed schema matches the verified local schema. Durable target saves are now
  available; existing profiles remain unset until users save their chosen targets.
- Walking energy is a broad derived estimate only with minutes, eligible profile
  weight, and ages 19–59 covered by the adult reference. It uses 2.8–3.8 MET and
  rounds the range outward to tens of kcal. It is separate from workout energy and never increases
  the food target. Automatic device sync remains deferred.
- Home and Nutrition show a decreasing calories-remaining ring. Unlogged intake
  is unknown; estimates are labeled and missing targets stay unavailable.
  Nutrition retains “Still logging” for partial logs and neutral over-target
  captions. Home hides below-ring captions and the meal count, keeping the inner
  value/unit and accessible calorie summary.
  The selected date uses its effective target version; a later target change
  never replaces an earlier day's estimate.
- Gentle motivation is off by default. A saved opt-in shows personal firsts and
  participation on at least three distinct days in the past week. Rest days,
  missed logging, and calories never incur a penalty.
- Signup resend uses an actual local-mail delivery and link test. The local
  confirmation template uses a token hash to support a different browser.
  Staging SMTP delivery and matching hosted template configuration are required
  before release sign-off; local evidence alone does not satisfy that gate.

Add these after the core loop works:

- Local workout and meal reminders
- Barcode scanning for packaged foods
- Voice meal entry
- More regional food databases
- Better recipe import from a pasted webpage URL
- Body measurements and progress photos
- Skill-specific training programs
- Plan deload and recovery weeks
- Pantry and ingredient inventory
- Budget estimates for grocery lists

## Later Features

Keep these out of the MVP:

- Photo-based portion and macro estimation
- Direct TikTok or Instagram importing
- Wearable integrations
- Social feed, friends, or leaderboards
- Coach or trainer marketplace
- Automatic exercise-form analysis
- Restaurant menu recognition
- Online grocery ordering
- Subscriptions and paid plans

## Suggested App Navigation

Use a small navigation surface for the first release:

- Home: today's workout, meals with compact target bars, and weekly workout
  completion with an optional rough workout-energy estimate
- Workouts: weekly plan, workout details, and session logging
- Nutrition: daily log, meal suggestions, and saved recipes
- Grocery: selected weekly grocery list, with past/current/future navigation
- Progress: calendar, trends, and history
- Settings: profile, targets, preferences, and data controls

Onboarding should be a separate flow before the main navigation.

## Initial Data Model

The first implementation should be able to represent these entities:

- `UserProfile`
- `Goal`
- `DailyTarget`
- `Exercise`
- `WorkoutPlan`
- `PlannedWorkout`
- `PlannedExercise`
- `MealPlan`
- `PlannedMeal`
- `WorkoutSession`
- `ExerciseLog`
- `Food`
- `Meal`
- `RecipeIngredient`
- `NutritionLog`
- `WeightEntry`
- `GroceryList`
- `GroceryItem`

Store dates as local calendar dates for daily logs and timestamps for events.
Keep planned values separate from completed values. Store nutrition source,
source version, assumptions, and confidence for AI-assisted entries. Store
generated grocery quantities separately from user-adjusted quantities.

## Next.js Implementation Constraints

- Use strict TypeScript and the Next.js App Router with a dependency set that
  supports the selected Next.js release.
- Use Supabase Auth and Supabase Postgres as the authoritative persistence layer
  for the first release.
- Use the Supabase SSR client and secure cookies for authenticated web sessions.
  Use browser storage such as IndexedDB only for cached read models and
  recoverable drafts; it must not become a competing source of truth.
- Use `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for
  client-safe configuration in local `.env.local` files; commit only an
  `.env.example` template.
- Keep calculation logic in pure, testable functions.
- Keep AI and nutrition-database credentials on a server, never in
  `NEXT_PUBLIC_*` variables.
- Design for responsive layouts, large text, keyboard input, focus management,
  reduced motion, and screen reader labels.
- Make the workout logger usable with one hand and with minimal screen reading
  during exercise.
- Treat PWA installation, service-worker caching, and web push as progressive
  enhancements. They must not be required for core logging or durable writes.

## MVP Acceptance Checklist

- A new user can complete onboarding in under five minutes.
- A user can create or sign in to an account and use the app with Supabase as the
  authoritative data store.
- Signing in on a new browser loads an existing account's profile and saved data
  immediately, without another onboarding flow or a manual refresh.
- A user can see BMR, BMI, estimated TDEE, calorie target or range, and macro targets.
- Invalid or unsupported health inputs do not produce automated targets.
- A user can create or receive a deterministic weekly plan that respects equipment,
  experience, schedule, and duration.
- The exercise catalog displays the bundled illustration for each supported exercise
  with accessible text and a text-only fallback.
- A user can create or receive an editable weekly meal plan with planned meals,
  servings, and trusted nutrition assumptions.
- A user can complete a workout and record actual performance.
- The next plan can use recorded performance for the documented RPE-based progression
  and regression rules.
- A user can log food manually and see daily totals.
- A user can enter a text meal and review AI/database matches before saving it.
- A user can create and reuse a custom meal.
- A user can generate and check off a weekly grocery list.
- Grocery state updates after each saved meal, serving, recipe, or grocery-item
  edit without overwriting explicit user corrections.
- A user can review completed workouts, nutrition days, and weight history.
- Workout completion excludes unscheduled rest gaps, while nutrition completeness
  includes every calendar day and distinguishes unlogged days from zero intake.
- A user can edit targets without losing historical logs.
- The app handles empty, loading, failure, and offline states without data loss;
  unsaved drafts are preserved and unsaved mutations are not presented as saved.
- Health estimates and AI nutrition values are clearly labeled as estimates.

## Recommended Build Order

1. Next.js project shell, App Router, responsive theme, Supabase browser/server
   clients, authentication, and repository contracts.
2. Onboarding, profile calculations, goals, settings, and authenticated data
   ownership.
3. Exercise catalog, workout templates, and weekly plan generation.
4. Weekly meal plan, trusted nutrition catalog, manual food logging, saved meals,
   and daily nutrition totals.
5. Workout session screen and performance history.
6. Grocery list generation, immediate edit updates, and merge behavior.
7. Calendar, weight entries, and progress trends.
8. Server-side AI text parsing, nutrition matching, confirmation UI, and tests.
9. Responsive accessibility, browser network-failure recovery, optional PWA
   manifest/service worker, data export, safety copy, and beta polish.

Do not start with AI-generated plans or photo recognition. First make the
underlying exercise, food, serving, and progression data reliable; AI should
make input faster without becoming the authority for calculations or safety.

## Implementation status note (2026-09-20)

The current implementation persists onboarding goal fields and profile food
preferences, hydrates historical workout plans and sessions, supports
per-exercise-slot workout overrides, carries planned-meal nutrition metadata,
logs saved meals atomically, and exposes the first M1.2 planned-meal/recipe
editor slice through authorized Supabase mutations. Onboarding, nutrition,
grocery, and in-progress session drafts are recoverable in the versioned
IndexedDB/localStorage draft repository and are never treated as durable until
the Supabase mutation succeeds. MVP-0 now also
includes revision-aware stale conflict handling, health eligibility metadata,
RPC preflight validation, and profile-only onboarding for unsupported health
screening outcomes (manual logging remains available). The local MVP-1 pass now
includes trusted USDA search/selection, normalized serving options, custom-food
persistence, correction controls, protected candidate-only AI extraction,
unified guided meal review, grouped recipe/history persistence, bounded
 progress history, and recoverable plan/recipe drafts. USDA release selection,
 provider deployment, grouped schema rollout, protected-function smoke, and
 the repeatable public/authenticated browser gates are recorded in
 `MVP_Priority_Matrix.md`. The two confirmed remote test accounts are retained
 for later testing; they are not deleted as part of candidate signoff.

### MVP-1 Settings and export contract

Settings stores `notificationsEnabled` as an authenticated profile preference.
It defaults to `false` for new and existing users, is opt-in, and is changed
through the authorized profile RPC. MVP-1 does not send reminders, push
notifications, or email notifications; delivery is a later feature. The shell
notification control is a link to this preference and never presents a
decorative unread state.

Export keeps the existing lossless JSON download and adds a deterministic ZIP
bundle. The bundle contains `manifest.json`, `export.json`, `metadata.csv`, and
one CSV file for every entity collection returned by `export_account_data`.
CSV fields preserve original units, ISO dates, source/version, assumptions,
confidence, estimated/user-provided flags, and nested values as JSON strings.

### MVP-1 conflict and draft contract

Every editable aggregate uses the shared expected-version and idempotency path.
An unchanged transport retry reuses its idempotency key; an explicit reapply
after a stale response refreshes the authoritative snapshot and uses a new key.
The active draft remains visible until the authoritative mutation succeeds or
the user explicitly discards it. Drafts are account-scoped, versioned, and
stored IndexedDB-first with a localStorage fallback. Legacy unscoped workout
keys are not bulk-cleared or exposed across accounts.

### MVP-1 nutrition provider contract

Production nutrition search is protected, on-demand USDA FoodData Central API
access. Search candidates include FDC ID, USDA data type, the configured
release/source label, preparation basis, canonical nutrients per 100 g, and a
provider revision of `<dataType>:<fdcId>`. Household serving options are shown
only when USDA supplies a positive gram weight. Starter foods remain explicitly
development/estimated fixtures and are not production USDA records.

Meal-photo analysis remains outside MVP-1 signoff. Its gated implementation is
photo -> provisional calculated preview -> food/portion/hidden-ingredient review
-> explicit save. See section 8 for privacy, validation and release gates.


## Account calendar preference and selected planning days

Start of week is an account preference covering Home weekly summaries, Nutrition,
Grocery, workout ordering and weekly completion, and the Progress month calendar.
Onboarding offers all seven weekdays and defaults to Sunday. Existing accounts
also transition to Sunday. Settings can change the preference independently of
health targets and workout prescriptions. Scheduled weekdays and actual dates do
not move when the grouping changes.

A confirmed change regroups the latest saved prescriptions into new versioned
weeks, retaining original versions and their prescribed nutrition. Completed
workouts, eaten history, and planned-to-actual links remain intact. Generated
grocery ingredients follow the regrouped meals. Each source list's custom items,
quantity overrides, checked state and removals move exactly once to the new week
containing its former start date. Carried edits without a generated counterpart
remain explicitly carried items. Grocery lists display a review notice. Switching
back must not resurrect inactive lists or duplicate edits.

Generate plan places Choose days before recipe choices. Its seven dated native
checkboxes follow the saved week preference, with Select all and Clear actions.
The current week starts with today onward selected; future weeks select all days;
past weeks select none. Any displayed date can be selected explicitly. Generation
fills selected empty slots only, retains the shared weekly recipe yield and all
eligibility rules, and never replaces planned, skipped or eaten records. No dates
means no assignments and a disabled save. Changing dates or shuffling creates a
fresh preview while preserving the other choices. The single final acknowledgment
covers the whole preview, warnings and unused servings. Recoverable drafts retain selected dates; old or
stale previews require a fresh review before save.

### Approved shared recipe additions (October 17, 2026)

Hainanese Chicken Rice, Korean Broccoli Side Dish and Tortang Talong with Chicken
are system defaults for current and new accounts. Copies retain saved ingredients,
cooking measurements, conversions, yields, meal slots, references and approved
covers. Shared ingredient records have no private dependencies. Personal originals
and logged history remain intact. Only Hainanese water is corrected, using a
separate zero-calorie record as explicitly confirmed by the author, including
its source personal recipe. Other authored content and uncertainty remain;
the release does not invent cooking instructions.

## Private cooking groups

Cooking groups are the limited exception to the MVP no-social-features boundary: one group per account, up to six members, with equal planning and grocery permissions. Settings generates a protected, case-insensitive six-character PIN, valid once for 15 minutes. A joining account reviews member display names and explicitly consents to sharing all current and future recipes and covers. Actual nutrition logs, health inputs and targets, workouts, Home, and Progress remain private.

Members must have matching Start of week preferences. Later changes require unanimous approval of the same proposal; membership changes invalidate pending proposals. Regrouping preserves dates, personal history, shared grocery edits and spending, with an audit record. Leaving revokes live collection access while preserving recipe, food and cover snapshots already used in saved plans. Connection does not import existing personal plans, lists or spending.

Nutrition and Grocery use one page each, without a Personal/Group mode switch. Nutrition keeps the owner's daily targets, planned meals, actual logging and recipes visible, with an Overview action beside Generate and one combined Recipes collection. The Cooking overview modal uses current saved assignments, grouping recipe versions into cooking cards with portions, whole batches, leftovers and expandable date/slot/member distributions. Skipped portions are excluded from totals; already-logged planned meals remain part of the weekly cooking plan. Each default appears once by catalog identity; customized variants stay separate. Owned archive preferences remain effective, including retained default snapshots. Member recipes show Shared by: display name in Recipe overview; defaults show Source: Default recipe. Other members' recipes offer View and Save personal copy, while owned recipes retain their existing actions. Connected Generate plan selects people, days, recipes, maximum batches, and Fill empty meals or Replace planned meals on selected days. People defaults to everyone; selecting only yourself still uses shared planning and groceries. Unselected members retain existing assignments and cooking requirements. Accounts without a group keep individual generation. An unverified membership blocks generation with Retry rather than switching persistence paths. Replacement affects only selected members and dates and preserves actual entries and linked planned meals. Partially occupied slots fill only empty eligible members, using the same recipe for each shared slot. Group allocations appear in each person's normal daily Nutrition plan; only the owner may log intake.

Personal portions reuse the 25/30/30/15 percent calorie shares, rounded to editable quarter servings between 0.25 and 4. The server enforces date-effective eligibility, remaining calories and structural planning constraints. Preferences are advisory. Portions are estimates. Maximum whole-batch counts default to 1 regardless of group size or selected people. Newly added recipes, unselected-card quantity staging and Select all use this default; manually edited and recovered draft limits remain unchanged when changing people or navigating steps. Retained assignments consume capacity; groceries buy the whole batches actually needed and the preview shows leftover servings. Recipe revisions remain distinct cooking batches. Replacements, portions, leftovers and incomplete results require review before saving. Individual Generate uses the same advisory review with its existing one-serving and weekly-yield rules.

Both Generate dialogs use a Classic Stack swiper in Choose recipes: swipe left to Skip and right to Add, with matching lavender Skip/X and mint Add/check buttons. Fresh plans and discarded drafts start with no recipes selected; Continue requires at least one selection and valid selected quantities, not decisions for every recipe. Restored drafts retain their selections and group batch limits, and the deck starts at the first unselected recipe. A one-time first-card demonstration moves left/right and highlights the corresponding action without selecting anything. It stops on interaction or leaving the step, and reduced motion removes scripted travel. Undo restores prior selections and quantities. Review choices lists every recipe with Added, Skipped or Not reviewed status and can reopen any card; its count is the catalog count, separate from the added count. Select all and Clear remain available and clear Undo history. Personal cards retain meal slots, yield, planned and remaining servings, with one serving per planned entry. Group cards show resource pills and a 1–100 batch editor defaulting to 1; unselected edits are staged locally until Add, while selected edits use existing validation and preview refresh. Invalid unselected text blocks Add only; invalid selected quantities block Continue and saving. Card gestures ignore inputs and preserve vertical scrolling, pointer cancellation and keyboard operation. Presentation-only navigation, hints and no-op decisions preserve acknowledgment; actual selection and quantity edits invalidate it. Selected recipes are candidates with preference warnings and enforced structural planning limits, and retained shared meals count toward their batch allowance. The preview counts new per-person date/meal-time assignments, excluding meals already kept in the plan. Recipes to cook describes whole batches needed and leftover servings. A current incomplete preview shows an initially collapsed Review unfilled meals section grouped by date and meal slot. Its count represents affected meal times where at least one selected person was unfilled, not missing member assignments or skipped intake. Toggling that disclosure preserves input and acknowledgment. Unknown planning warnings and the no-meals-fit explanation stay visible outside the disclosure. Stale, loading and failed preview warning summaries are hidden; zero assignments still cannot be saved. Existing draft recovery and authoritative preview/commit behavior are unchanged. Recipes and both Generate dialogs append “(edited)” to confirmed customized defaults as display-only names. Owned customization links and the shared read model’s derived isEditedDefault flag identify these versions; same-name personal recipes and retained copies without provenance are not guessed to be edited defaults. Missing calories and time stay explicit, and missing complexity follows the existing Medium default.

Connected Grocery shows one categorized list and one shared PHP spending total with a single week navigator, Refresh action and extra-item form. Private extras and separate private spending are removed. Each member enables sharing of their own historical, current and future saved weeks through the disclosed Generate PIN or Connect and share action; another member cannot give this consent for them. The notice explains all-week sharing, recorded spending added once, group retention after leaving, and separate draft review. Existing connected members receive a one-time Share groceries with your group dialog on Groceries, with Share groceries and Not now. Closing or Escape also saves a caller-only dismissal for that membership without consenting; Enable grocery sharing in Cooking group settings reopens review. New memberships require fresh consent. Transfers preserve separate matching rows, quantities, checked state, overrides and removals, and add each recorded spending amount once, including explicit zero. Unknown spending remains unknown. Each week transfers atomically with revision checks, durable receipts and resumable retries. Archived calendar copies are not imported again. Source weeks map to the group week containing their start date and retain provenance and review notices when regrouped. Future shared groceries include consenting members’ independent meal-plan requirements, shared cooking and manual extras without duplicating group projections. Device-local drafts remain unsaved until explicitly reviewed and saved to the group. A recovered spending draft replaces the final shared amount the member confirms. Leaving retains transferred purchases and spending with the group and archives the original personal source headers; fresh personal lists do not bring transferred history back or send it to another group. Unconnected accounts retain the personal grocery workflow. Nutrition logs, health data and meal history are not shared by grocery consent. Every member may edit group portions, recipes and skipped state through revision-checked saves; recorded intake remains intact.

Replace mode protects linked planned-meal history even if the owner later corrects the actual entry's date or meal slot. A corrected actual entry never makes its original planned basis replaceable.

Cooking overview identifies the signed-in member with “(you)” in participant and assignment labels, comparing account IDs rather than display names.

Successful generation records Recent: <display name>, <MM/DD/YY>, recipe-card summaries and included members. Creator and recipients receive one persistent notice per saved generation on Nutrition or Grocery, acknowledged across routes, devices and future logins. The latest summary can be reopened. Its modal is titled “You're all set!” and places an Overview subheading after generation details and before the saved recipe grid. Superseded summaries retain a separate notice that a newer generation supersedes them. Done fills the available footer width below 640px and remains content-sized at larger widths; dismissal and focus return are unchanged. Preview, Shuffle and failed saves do not update attribution.

### Advisory Generate review

Generation is a guided modal with one active page per step. Personal planning follows
days, recipes, daily preview, unused servings and final review.
Connected planning combines people, days and planning mode on one Setup page,
followed by recipes, preview, whole-batch cooking requirements
and final review. Setup requires at least one person and one date; all three
related Review edit actions return to Setup. Step count and progress reuse the
onboarding design. Required choices and invalid numeric inputs block Continue;
Back remains available during preview failures. Empty summaries retain their
step with explicit copy. Zero-assignment previews remain reviewable but unsavable.

Final Review gathers selection summaries with Edit shortcuts, recipe warnings,
relevant daily warnings, replacements, unfilled meals and the acknowledgment.
Recipe warnings have no separate step; their disclosure and Remove recipe actions
remain available in Review. Removing a recipe refreshes the preview and clears
acknowledgment while retaining the current Review page. Save plan is
available only on this final step. Navigating steps does not regenerate, persist
navigation state or clear acknowledgment. Actual planning edits still invalidate
review. Draft recovery restores choices and restarts at the first step. Saving
locks navigation and dismissal and preserves the existing retry contract.

Both generation dialogs offer Discard draft in the restored-draft notice. It
clears only the current account/week draft (and current group for connected
generation), then returns to step one with fresh defaults and acknowledgment
cleared. Group defaults select current members, future days and Fill mode, with no
recipes selected and staged batch quantities starting at one. Personal generation reuses its initial choices.
Resetting also clears portion/batch text and preview-navigation/disclosure state.
Untouched reset defaults are not immediately saved as another recoverable draft;
subsequent edits resume recovery. Storage failure preserves choices with retry
guidance. Discarding does not save a plan or alter planned meals or actual logs.

Both Generate dialogs provide a resulting-day preview using the reusable date
selector; connected generation also selects a person from the selected members.
Retained meals are Kept, generated assignments are New, and replaced/skipped
prescriptions are excluded. Linked planned prescriptions remain without exposing
actual intake. Every slot shows Estimated servings: personal and retained
quantities are read-only; new group assignments retain editable 0.25–4 estimates.

Current cooking-group membership permits viewing selected members’ retained
personal planned meal names, portions and planned nutrition for selected
generation dates, without a separate opt-in. Connection disclosures and Cooking
group settings explain this visibility. This is distinct from grocery consent,
which does not share meal history. Actual food logs, health inputs, private target
facts and detailed preference reviews remain private. Leaving revokes live
preview access. Saved histories remain unchanged.

Both Generate dialogs initially collapse complete Recipe warnings and Daily
preference warnings sections, showing affected-recipe/day counts. Expanded recipe
reviews show all cards and existing removal actions. Group Review unfilled meals
uses the same presentation and retains its affected-meal-time count. Each expanded
section ends with a lavender Collapse all action that closes only that section,
returns focus to its summary and brings it into view without animation. Empty
sections are omitted; other warning-review callers retain their complete, read-only presentation. The generation summary omits recorded warning lists.
Disclosures persist through step navigation and reset for a new preview. Group
Setup, Choose recipes and Review move the selected planning, batch-limit and
private-warning explanations into their current step help. The redundant Preview
assignment explanation and standalone unfilled-meal message are removed. Personal
help retains its fixed one-serving rules. The final acknowledgment has a 24px
checkbox and a fully clickable label panel. Help, person/date navigation and
disclosures preserve acknowledgment and make no preview requests. Planning/portion
changes and recipe removal still require fresh review.
A missing complete group response shows an actionable error and blocks saving.

Both Generate dialogs show “Cost checks are temporarily paused.” once. All seeded,
personal and shared recipe cost scores resolve to zero; stored cost preferences
remain unchanged. Recipe warnings appear in final Review, grouped by selected recipe
(including unused recipes), with cooking-time facts, source/estimated nutrition
uncertainty, dietary conflicts, and prominent matched ingredients/avoided terms.
Missing time is explicit. Remove recipe unchecks the existing selection; in
connected generation this removes it for everyone. No per-recipe confirmation.
Daily carbohydrate warnings also appear in Review, grouped by date with estimated
totals, saved thresholds and contributing recipes. Incomplete totals cannot be
assessed reliably. Operational and unfilled-slot messages remain visible.

One final acknowledgment covers assignments, recipe/allergy/diet warnings,
portions, replacements, leftovers, unused servings and unfilled meals. Selection,
portion, input, relevant settings and preview changes invalidate review. Legacy
drafts recover selections but require a fresh advisory preview. Loading, failed,
stale, invalid and zero-assignment previews remain unsavable.

Connected previews expose only the viewer's detailed personal matches and a
general reminder to consider other members' needs. Commit retains each selected
recipient's private warning snapshot; later edits/settings do not rewrite it.
The generating account's acknowledgment is not unanimous pre-save approval.
The generation summary omits the recorded recipe/daily warning lists. Detailed
warnings remain in Generate plan's Review step before saving. The completion
summary centers You're all set! above the supplied check-done animation, then
shows Generated by, week/date, selected people, assignment counts and the cooking
overview. The checkmark plays once and holds its final frame; reduced motion or
animation failure uses its completed poster. Done and Close remain immediately
available. Reopened summaries and recipient notices use the same presentation.
“Selected people” shows actual new assignment counts for each selected account,
including zero, with ID-based “(you)” labels when names match.

Ingredient-based recipes admitted by advisory Generate retain their nutrition
provenance in saved planned records: AI-estimated ingredients stay low confidence,
and manual ingredient nutrition is not labeled trusted catalog. This changes
future source/confidence metadata, not nutrition numbers or historical records.

### Deferred weekly-generation validation work

Tracking date: October 22, 2026. Status: deferred for a later development
iteration; no release date is assigned. This follow-up applies to both individual
and connected-account Generate. The implemented `advisory_v1` behavior remains
the current contract until a separate product decision and verified release
replace it. These checks must not be silently re-enabled as a bug fix.

The change separates preference assessment from structural validation. Recipes
with preference conflicts remain available for allocation, with recipe warnings,
daily carbohydrate review where applicable, optional Remove recipe actions and
one final acknowledgment. A warning is not a claim that a recipe is suitable or
safe. Saved preferences are retained so their meaning can be revisited without
requiring users to enter them again.

| Check | Current Generate behavior | Work to address in a later iteration |
|------|---------------------------|--------------------------------------|
| Cost category / meal budget | Classification is paused. Seeded, personal and shared recipe scores resolve to `0`; saved budget preferences remain unchanged. Generate states that cost checks are temporarily paused. Zero is a temporary classification value, not a price or a claim that cooking is free. | Define an explainable cost model and its data source. Decide whether costs describe a serving, a whole batch or weekly shopping; how ingredient quantities, currency/region and missing prices are handled; and how existing Budget-friendly/Balanced/Flexible preferences map to it. Distinguish unknown cost from a real zero before using cost to rank or exclude recipes. |
| Cooking time | Compare the saved whole-recipe time with the viewer's saved preference and warn when it exceeds it. Missing time is explicit; a valid zero-minute recipe is distinct from missing time. A time warning does not exclude the recipe. | Define whether the preference concerns total elapsed time, active preparation, each batch or the week's cooking workload. Review missing/estimated times and shared cooking across several members. Decide whether the eventual behavior remains advisory, affects ranking, or offers an explicitly chosen limit. |
| Eating style / dietary preferences | Ingredient conflicts produce warnings rather than exclusion. Source-provided, manually entered and AI-estimated nutrition remain usable when structurally valid, with uncertainty visible. | Improve structured ingredient/diet metadata and matching beyond the current catalog and term rules. Cover custom and renamed ingredients, substitutions and unmeasured ingredients. Define treatment of unknown or unverified data and any user-selected enforcement mode before introducing exclusions. |
| Allergies / foods to avoid | Show prominent matched ingredient names and saved terms for the affected viewer, including matches in unmeasured ingredients. Users may remove the recipe or keep it in the acknowledged selection. Matching does not establish allergy safety. | Review matching coverage, synonyms, compound ingredients, false positives/negatives and missing ingredient information. Establish the intended allergy-specific interaction and any blocking behavior through an explicit product/safety review. Preserve private per-member settings and never infer that an unmatched recipe is safe. |
| Low-carb / Keto-style carbohydrate preferences | Assess estimated **total** daily carbohydrate against the existing 130 g / 50 g preferences. Warn without reducing portions or leaving slots empty solely to satisfy those thresholds. Include retained meals and recorded intake without double-counting linked planned meals; explain when incomplete nutrition prevents reliable assessment. | Revisit threshold assumptions, daily accounting, nutrition completeness and uncertainty. Decide whether to retain warnings, influence recipe ranking or offer an opt-in limit. Test retained/replaced/logged meals, partial days, edited servings and mixed nutrition sources before changing allocation or save validation. |

Authorization, membership, recipe revisions, usable numeric nutrition, valid
yields and supported meal slots, eligible targets/dates, occupied and protected
meals, portion bounds, batch capacity, existing calorie checks, concurrency and
idempotency remain enforced. These structural checks are not deferred with the
preference work. Loading, failed, stale, invalid and zero-assignment previews
remain unsavable, and the current valid preview requires acknowledgment.

Before closing this follow-up:

1. Approve and document the intended behavior for each check, including unknown
   values, warnings versus ranking versus exclusion, and user control. Do not
   equate a saved preference with permission to introduce an automatic exclusion.
2. Apply the agreed behavior consistently to both Generate dialogs, the pure
   allocators, SQL validation, commit paths and later plan edits. Preserve usable
   nutrition provenance and never manufacture missing nutrient values.
3. Version any policy change and require a fresh preview/review while recovering
   valid selections. Preserve existing plan policies, historical nutrition,
   generation-time warning snapshots and saved preferences.
4. Keep connected previews viewer-private. Other members receive only their own
   private post-save reviews; no new unanimous approval flow is implied.
5. Verify seeded/custom/shared recipes, known/missing/zero time and cost data,
   ingredient and allergy matching, carbohydrate totals and incomplete data,
   preview freshness, acknowledgment, allocation, save/edit behavior and privacy.
   Complete the relevant utility, database/RLS and isolated browser tests plus
   responsive/accessibility checks before a verified rollout.

Engineering compatibility and rollout requirements are owned by
[ARCHITECTURE.md](ARCHITECTURE.md#future-generation-policy-changes).


### Reviewed manual meal additions

The optional acknowledged `advisory_v1` manual-add intent creates a new
server-owned advisory plan version, including when the current week was
enforced. Older versions, preference snapshots and logged history stay intact.
Later edits and calendar copies inherit that version policy; an ordinary edit
cannot switch an enforced version to advisory. Legacy additions without the
review intent retain their restrictions. Usable source-provided, user-entered
and estimated nutrition is allowed with visible uncertainty; missing/invalid
nutrition, invalid portions, inaccessible/archived recipes, stale profile or
recipe revisions and ineligible targets still block. Planning never records
intake. Direct Log meal records exactly the displayed portion. Stable submitted
identities survive failed saves and cross-route draft recovery; selection/portion
changes or a refreshed planning basis start a new intent. Pending saves lock
competing actions and dismissal. Confirmed success clears only that slot draft.
Saved recipes support logging their full set of up to 100 measured ingredients,
including through a planned portion’s check action. AI-assisted meal reviews
remain limited to 10 ingredients. An invalid count reports the actual limit;
valid recipes with more than 10 ingredients do not require another review.

### Automatic categories for extra groceries

Extra-item entry suggests Produce, Protein, Dairy, Grains, Pantry or Other using a versioned deterministic dictionary, specific compound rules and conservative whole-word spelling matches. Explicit draft selections override scoped saved preferences, which override dictionary suggestions. Supported descriptors such as fresh do not prevent a match; unrelated extra words do. Ambiguous names fall back to Other. Matching never renames, links a nutrition food, converts quantities or merges items.

Category is editable before Add and alongside quantity for manually added rows. Successful explicit corrections are remembered for the same normalized full name: personal choices remain private, and group choices remain group-scoped. Use automatic category clears a remembered choice on successful save. Existing rows retain categories until edited, including after regeneration and transfers. Generated rows cannot be recategorized through this control.

After server confirmation, the existing accessible toast reports saved quantity, unit, name and destination: "2 pcs tomatos added to Produce." or "2 pcs tomatos moved to Produce." Manual items retain no origin badge. Drafts retain explicit choices; failed saves and Cancel teach nothing. Failed preference reads retain automatic suggestions with Retry. Late reads cannot overwrite explicit choices or cross account/group boundaries.

New manually added grocery names are trimmed and their first letter is capitalized when saved, for both personal and shared lists. Remaining casing, acronyms and spelling are preserved. Existing saved items are unchanged; category preference keys remain case-insensitive.

### Grocery item name suggestions

Personal and shared extra-item forms offer up to six name suggestions after two non-whitespace characters. Dictionary matches appear immediately; an authenticated history read follows a 150 ms debounce. History includes saved generated ingredients and manual extras, including checked items, but excludes removed rows and inactive personal headers. Personal history stays account-scoped; shared history is limited to the current group.

Exact, phrase-prefix and word-prefix matches rank ahead of dictionary spelling fallback. Within a match tier, historical names take priority, followed by frequency, latest saved list week and alphabetical order. Suggestions are deduplicated by the existing Unicode/case/whitespace key. Dictionary recognition aliases use canonical suggestion spellings, while historical names retain saved spelling and casing with first-letter formatting.

Choosing a suggestion updates only the draft name, preserves quantity/unit and resolves its category through existing rules. Add still saves the item. Arbitrary names remain valid. Escape, Tab and blur never select automatically; Enter selects the active option without submitting while the dropdown is open. Failed reads retain dictionary suggestions and input with Retry past items. Late responses never replace typed or selected text, and selecting a suggestion creates no durable facts.

### Shared grocery original-adder attribution

Manually added shared groceries show Added by followed by the original adder's current group profile name, including for the current viewer. Quantity/category edits, checking and regeneration preserve that identity. Transferred manual groceries may use verified source ownership. Unknown or departed adders have no attribution; personal rows and Generated badges retain their behavior. The manual shared row no longer says adjusted by you. Add controls share a 48px height and keep the pending spinner.

### Grocery row checking and removal feedback

Personal and shared grocery rows can be checked or unchecked by clicking their name, displayed quantity, provenance, or blank card space. The native checkbox remains the keyboard control. Card-wide checking pauses while the quantity/category editor is open; its checkbox remains available when unlocked. Controls, retry actions, and text selection never also toggle the row. Pending mutations prevent duplicate activation and retain authoritative checked state.

Item cards use loaders rather than visible action-progress captions. Checking/unchecking shows a 16px spinner fully inside the upper-right corner without moving controls or reserving a right-side gutter. Rows retain symmetric padding and the quantity/action row uses the available width. Save, Cancel and Delete replace their own icon while pending. One visually hidden live region announces progress and active controls expose a busy state. Errors, validation and recovery guidance remain visible; total-amount feedback is unchanged. The item remains visible until removal is confirmed. Failure restores icons and retains the item and any quantity/category draft for retry; success retains existing refresh and focus restoration.
