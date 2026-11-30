import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createLocalAccount, createAuthenticatedContext, deleteLocalAccount, type LocalAccount } from "./local-account";
import { createSupabaseRepository } from "../src/services/supabaseRepository";
import { cookingGroupRepository } from "../src/services/cookingGroupRepository";
import { addDays, startOfWeek, todayKey } from "../src/utility/dates";
import { groceryItemOrigin } from "../src/utility/groceryItemOrigin";
import { nutritionWeekSnapshot } from "../src/utility/nutritionWeek";
import type { Database } from "../src/types/database.generated";
import type { UserProfile } from "../src/types/domain";

async function onboard(account: LocalAccount, name: string) {
  const client = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const login = await client.auth.signInWithPassword(account); if (login.error || !login.data.user) throw login.error;
  const repository = createSupabaseRepository(client);
  const profile: UserProfile = { id: login.data.user.id, name, age: 30, sex: "female", heightCm: 165, weightKg: 65, units: "metric", weekStartsOn: 0, experience: "beginner", equipment: ["none"], daysPerWeek: 3, sessionMinutes: 30, goal: "maintain", dietaryPattern: "No restrictions", allergies: [], notificationsEnabled: false, targetEligibility: "eligible", createdAt: new Date().toISOString() };
  await repository.completeOnboarding({ profile, currentSnapshot: (await repository.load())!, idempotencyKey: crypto.randomUUID() });
  return { repository, group: cookingGroupRepository(client) };
}

async function checkAddAlignment(page: Page, shared: boolean, mobile: boolean) {
  const quantity = page.getByRole("textbox", { name: shared ? "Extra item quantity" : "Quantity", exact: true });
  const controls = page.getByRole("group", { name: shared ? "Extra item quantity controls" : "Quantity controls", exact: true });
  const unit = page.getByRole("combobox", { name: shared ? "Extra item unit" : "Unit", exact: true });
  const add = page.getByRole("button", { name: "Add to list", exact: true });
  const refresh = page.getByRole("button", { name: "Refresh", exact: true });
  await expect(refresh).toBeEnabled();
  await expect(refresh).toHaveText("");
  await expect(refresh).toHaveCSS("width", "44px");
  await expect(refresh).toHaveCSS("height", "44px");
  await refresh.focus();
  await expect(refresh).toBeFocused();
  await expect(page.getByRole("tooltip", { name: "Refresh", exact: true })).toBeVisible();
  await refresh.press("Escape");
  await expect(page.getByRole("tooltip", { name: "Refresh", exact: true })).toHaveCount(0);
  await expect(add).toHaveText("Add to list");
  await expect(add.locator(".lucide-shopping-cart-plus")).toBeVisible();

  async function checkLayout(wrapped: boolean) {
    const [quantityBox, unitBox, addBox] = await Promise.all([quantity.boundingBox(), unit.boundingBox(), add.boundingBox()]);
    expect(quantityBox!.height).toBeGreaterThanOrEqual(48);
    expect(unitBox!.height).toBe(48);
    expect(addBox!.height).toBeGreaterThanOrEqual(48);
    expect(Math.abs(unitBox!.y - quantityBox!.y)).toBeLessThanOrEqual(1);
    if (wrapped) {
      expect(addBox!.y).toBeGreaterThanOrEqual(unitBox!.y + unitBox!.height);
      const controlBox = await controls.boundingBox();
      expect(Math.abs(addBox!.x - controlBox!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(addBox!.width - controlBox!.width)).toBeLessThanOrEqual(1);
    } else {
      expect(Math.abs(addBox!.y - unitBox!.y)).toBeLessThanOrEqual(1);
      expect(addBox!.x).toBeGreaterThanOrEqual(unitBox!.x + unitBox!.width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  for (const [width, wrapped] of [[561, false], [397, true], [1440, false]] as const) {
    await page.setViewportSize({ width, height: 953 });
    await checkLayout(wrapped);
  }
  await page.setViewportSize({ width: 320, height: 930 });
  const enlarged = await page.addStyleTag({ content: "html { font-size: 200% !important }" });
  await checkLayout(true);
  await enlarged.evaluate(element => element.parentNode?.removeChild(element));
  await page.setViewportSize({ width: mobile ? 412 : 1440, height: 930 });
}

test("shared Grocery opens recipe details in place and loads read-only item sources", async ({ browser }, info) => {
  const account = await createLocalAccount("grocery-summary-owner");
  const peerAccount = await createLocalAccount("grocery-summary-peer");
  const context = await createAuthenticatedContext(browser, process.env.PLAYWRIGHT_BASE_URL!, account);
  try {
    const owner = await onboard(account, "Grocery Summary Owner");
    const peer = await onboard(peerAccount, "Grocery Summary Peer");
    const invite = await owner.group.command({ action: "invite", grocerySharingAcknowledgment: "all-weeks-v1", idempotencyKey: crypto.randomUUID() });
    const review = await peer.group.command({ action: "inspect-pin", pin: invite.pin! });
    await peer.group.command({ action: "join", grocerySharingAcknowledgment: "all-weeks-v1", pin: invite.pin!, groupRevision: review.group!.revision, idempotencyKey: crypto.randomUUID() });
    const weekOf = startOfWeek(todayKey(), 0);
    const week = await owner.group.load(weekOf);
    const recipe = week.recipes.find(item => item.id === "meal-korean-beef-bowl")!;
    const preview = await owner.group.preview({
      reviewPolicyVersion: "advisory_v1", groupId: week.group!.id, weekOf,
      memberIds: [(await owner.repository.load())!.userId], selectedDates: [todayKey()], mode: "replace",
      recipes: [{ id: recipe.id, revision: recipe.revision ?? 1, maxBatches: 2 }], seed: "grocery-summary-test", overrides: {},
    });
    await owner.group.command({ action: "commit", previewId: preview.id, acknowledged: true, idempotencyKey: crypto.randomUUID() });
    const saved = await owner.group.load(weekOf);
    await owner.group.command({ action: "acknowledge", generationId: saved.generation!.id, idempotencyKey: crypto.randomUUID() });
    const generatedItem = saved.grocery!.items.find(item => item.id.startsWith("cg-") && !item.removed)!;
    const page = await context.newPage();
    await page.setViewportSize({ width: info.project.name === "mobile" ? 397 : 1440, height: 953 });
    await page.goto("/grocery");
    const summary = page.getByRole("region", { name: "Generation summary" });
    const listHeading = page.getByRole("heading", { name: "Grocery list", exact: true });
    const category = page.getByRole("heading", { name: generatedItem.category, exact: true, level: 3 });
    await expect(summary).toBeVisible();
    expect((await summary.boundingBox())!.y).toBeGreaterThan((await listHeading.boundingBox())!.y);
    expect((await summary.boundingBox())!.y).toBeLessThan((await category.boundingBox())!.y);
    const disclosure = summary.locator("details");
    const summaryToggle = summary.locator("summary");
    const recipeButton = summary.getByRole("button", { name: new RegExp(recipe.name) });
    await expect(disclosure).toHaveJSProperty("open", false);
    await expect(recipeButton).toBeHidden();
    await summaryToggle.press("Enter");
    await expect(recipeButton).toBeVisible();
    await expect(recipeButton).toContainText(/assigned servings?/);
    await summaryToggle.press("Enter");
    await expect(recipeButton).toBeHidden();
    await expect(page.getByRole("button", { name: "View generation summary", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Next grocery week" }).click();
    await expect(page.getByRole("button", { name: "Refresh", exact: true })).toBeEnabled();
    await expect(summary).toHaveCount(0);
    await page.getByRole("button", { name: "Previous grocery week" }).click();
    await expect(summary).toBeVisible();
    await expect(disclosure).toHaveJSProperty("open", false);

    const row = page.getByRole("listitem", { name: generatedItem.name, exact: true }).and(page.locator(`[data-grocery-item="${generatedItem.id}"]`));
    await expect(row.getByText("Recipes using this item", { exact: true })).toHaveCount(0);
    const sourcesRpc = "**/rest/v1/rpc/get_grocery_recipe_sources";
    await page.route(sourcesRpc, route => route.abort());
    await row.getByRole("button", { name: `Edit quantity for ${generatedItem.name}` }).click();
    const quantity = row.getByRole("textbox", { name: `Quantity for ${generatedItem.name}` });
    await quantity.fill("42");
    await expect(row.getByRole("alert")).toContainText("Recipe sources could not be loaded.");
    await page.unroute(sourcesRpc);
    await row.getByRole("button", { name: "Retry recipe sources" }).click();
    await expect(row.getByRole("list", { name: "Recipes using this item" })).toHaveText(recipe.name);
    await expect(quantity).toHaveValue("42");
    await row.getByRole("button", { name: `Cancel quantity edit for ${generatedItem.name}` }).click();
    await expect(row.getByRole("list", { name: "Recipes using this item" })).toHaveCount(0);

    const groceryUrl = page.url();
    const recipeRpc = "**/rest/v1/rpc/get_cooking_recipe";
    await page.route(recipeRpc, route => route.abort());
    await summaryToggle.click();
    await recipeButton.click();
    const details = page.getByRole("dialog", { name: "Recipe overview" });
    await expect(details.getByRole("alert")).toContainText("Recipe unavailable");
    await page.unroute(recipeRpc);
    await expect(page).toHaveURL(groceryUrl);
    await details.getByRole("button", { name: "Retry recipe", exact: true }).click();
    await expect(details.getByRole("heading", { name: recipe.name, exact: true })).toBeVisible();
    await expect(page).toHaveURL(groceryUrl);
    await details.getByRole("button", { name: "Close", exact: true }).press("Escape");
    await expect(details).toBeHidden();
    await expect(disclosure).toHaveJSProperty("open", true);
    await expect(recipeButton).toBeFocused();
    await expect(page).toHaveURL(groceryUrl);
  } finally {
    await context.close();
    await deleteLocalAccount(peerAccount);
    await deleteLocalAccount(account);
  }
});

for (const shared of [false, true]) {
  test(`${shared ? "shared" : "personal"} grocery filters and sort are remembered separately for each week`, async ({ browser }, info) => {
    const account = await createLocalAccount("grocery-view-owner");
    const peerAccount = shared ? await createLocalAccount("grocery-view-peer") : null;
    const context = await createAuthenticatedContext(browser, process.env.PLAYWRIGHT_BASE_URL!, account);
    try {
      const owner = await onboard(account, "Grocery view owner");
      if (peerAccount) {
        const peer = await onboard(peerAccount, "Grocery view peer");
        const invite = await owner.group.command({ action: "invite", grocerySharingAcknowledgment: "all-weeks-v1", idempotencyKey: crypto.randomUUID() });
        const review = await peer.group.command({ action: "inspect-pin", pin: invite.pin! });
        await peer.group.command({ action: "join", grocerySharingAcknowledgment: "all-weeks-v1", pin: invite.pin!, groupRevision: review.group!.revision, idempotencyKey: crypto.randomUUID() });
      }
      const currentWeek = startOfWeek(todayKey(), 0);
      const nextWeek = addDays(currentWeek, 7);
      const load = async (weekOf: string) => shared ? (await owner.group.load(weekOf)).grocery : (await owner.repository.loadNutritionWeek(weekOf)).grocery;
      for (const [weekOf, names, category] of [
        [currentWeek, ["Apple", "Pear", "Banana"], "Produce"],
        [currentWeek, ["Swiss Cheese", "Cream Cheese"], "Dairy"],
        [nextWeek, ["Milk", "Yogurt"], "Dairy"],
      ] as const) {
        for (const name of names) {
          const categoryChoice = { category };
          if (shared) {
            const week = await owner.group.load(weekOf);
            await owner.group.command({ action: "grocery", groupId: week.group!.id, weekOf, revision: week.revision, operation: "add", name, quantity: 2, unit: "pcs", categoryChoice, idempotencyKey: crypto.randomUUID() });
          } else {
            const snapshot = nutritionWeekSnapshot((await owner.repository.load())!, await owner.repository.loadNutritionWeek(weekOf));
            await owner.repository.addCustomGrocery({ name, quantity: 2, unit: "pcs", categoryChoice, currentSnapshot: { ...snapshot, grocery: snapshot.grocery ?? { id: `gl-${weekOf}`, weekOf, items: [] } }, idempotencyKey: crypto.randomUUID() });
          }
        }
      }
      if (shared) {
        const week = await owner.group.load(currentWeek);
        await owner.group.command({ action: "grocery", groupId: week.group!.id, weekOf: currentWeek, revision: week.revision, operation: "amount", amount: 42500, idempotencyKey: crypto.randomUUID() });
      } else {
        const snapshot = nutritionWeekSnapshot((await owner.repository.load())!, await owner.repository.loadNutritionWeek(currentWeek));
        await owner.repository.setGroceryTotalAmount({ weekOf: currentWeek, totalAmountCentavos: 42500, calendarRevision: snapshot.profile!.calendarRevision!, expectedVersions: { groceryRevision: snapshot.grocery!.revision }, currentSnapshot: snapshot, idempotencyKey: crypto.randomUUID() });
      }
      const page = await context.newPage();
      const writes: string[] = [];
      page.on("request", request => {
        if (request.method() !== "POST") return;
        const rpc = new URL(request.url()).pathname.split("/").at(-1);
        if (rpc === "mutate_cooking_group_week" && request.postDataJSON()?.p_payload?.action === "grocery") writes.push(rpc);
        if (rpc && ["add_custom_grocery_item", "set_grocery_quantity", "remove_grocery_item", "toggle_grocery_item", "set_grocery_total_amount", "regenerate_grocery"].includes(rpc)) writes.push(rpc);
      });
      await page.setViewportSize({ width: info.project.name === "mobile" ? 390 : 1440, height: 900 });
      await page.goto("/grocery");
      const trigger = page.getByRole("button", { name: "Filter and sort", exact: true });
      const dialog = page.getByRole("dialog", { name: "Filter and sort", exact: true });
      const names = () => page.locator("[data-grocery-item]").evaluateAll(rows => rows.map(row => row.getAttribute("aria-label")));
      const apply = () => dialog.getByRole("button", { name: "Apply", exact: true }).click();
      const currentOrder = ["Pear", "Banana", "Apple"];
      await expect(trigger).toHaveText("");
      await expect(trigger).toHaveCSS("width", "44px");
      await expect(trigger).toHaveCSS("height", "44px");
      await trigger.click();
      await expect(dialog.getByRole("searchbox", { name: "Item name" })).toBeFocused();
      await dialog.getByLabel("Shopping status").selectOption({ label: "Unchecked" });
      await dialog.getByRole("button", { name: "Produce", exact: true }).click();
      await dialog.getByLabel("Item source").selectOption({ label: "Manually added" });
      await dialog.getByLabel("Sort by").selectOption({ label: "Z–A" });
      const viewport = page.viewportSize()!;
      await page.setViewportSize({ width: 320, height: 900 });
      const textSize = await page.addStyleTag({ content: "html { font-size: 200% !important }" });
      expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      await textSize.evaluate(element => element.parentNode?.removeChild(element));
      await page.setViewportSize(viewport);
      await dialog.screenshot({ path: info.outputPath("grocery-filter-and-sort.png") });
      await apply();
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveAttribute("aria-description", "Custom grocery view active");
      await expect.poll(names).toEqual(currentOrder);
      await expect(page.getByText(/^3 of \d+ items$/)).toBeVisible();

      await page.getByRole("button", { name: "Next grocery week" }).click();
      await expect(page.getByRole("listitem", { name: "Milk", exact: true })).toBeVisible();
      await trigger.click();
      await dialog.getByRole("searchbox").fill("YOGURT");
      await dialog.getByLabel("Sort by").selectOption({ label: "A–Z" });
      await apply();
      await expect.poll(names).toEqual(["Yogurt"]);
      await page.reload();
      await expect.poll(names).toEqual(currentOrder);
      await page.getByRole("button", { name: "Next grocery week" }).click();
      await expect.poll(names).toEqual(["Yogurt"]);
      await trigger.click();
      await dialog.getByRole("button", { name: "Reset", exact: true }).click();
      await dialog.getByRole("searchbox").press("Escape");
      await expect.poll(names).toEqual(["Yogurt"]);
      await trigger.click();
      await dialog.getByRole("searchbox").fill("Missing item");
      await apply();
      await expect(page.getByRole("heading", { name: "No items match your filters" })).toBeVisible();
      await page.getByRole("button", { name: "Reset filters and sort", exact: true }).click();
      await expect(page.getByRole("listitem", { name: "Milk", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Previous grocery week" }).click();
      await expect.poll(names).toEqual(currentOrder);
      await expect(page.getByText("₱425.00", { exact: true })).toBeVisible();
      expect(writes).toEqual([]);

      await page.getByRole("checkbox", { name: "Mark Pear as done", exact: true }).press("Space");
      await expect.poll(names).toEqual(["Banana", "Apple"]);
      await expect(page.getByRole("checkbox", { name: "Mark Banana as done", exact: true })).toBeFocused();

      const currentItems = (await load(currentWeek))!.items;
      const listOrder = (["Produce", "Dairy"] as const).map(category =>
        currentItems.filter(item => item.category === category && !item.removed && groceryItemOrigin(item) !== "Generated").map(item => item.name),
      );
      const sortBy = dialog.getByLabel("Sort by");
      const categoryHeadings = page.getByRole("heading", { level: 3, name: /^(Produce|Dairy)$/ });
      await trigger.click();
      await dialog.getByLabel("Shopping status").selectOption({ label: "All statuses" });
      await dialog.getByRole("button", { name: "Dairy", exact: true }).click();
      await sortBy.selectOption({ label: "List order" });
      await apply();
      await expect.poll(names).toEqual(listOrder.flat());
      await expect(categoryHeadings).toHaveText(["Produce", "Dairy"]);

      const [firstDairy, secondDairy] = listOrder[1];
      const firstDairyCheckbox = page.getByRole("checkbox", { name: `Mark ${firstDairy} as done`, exact: true });
      await firstDairyCheckbox.press("Space");
      await expect(firstDairyCheckbox).toBeChecked();
      for (const [sort, expected] of [
        ["A–Z", ["Apple", "Banana", "Pear", "Cream Cheese", "Swiss Cheese"]],
        ["Z–A", ["Pear", "Banana", "Apple", "Swiss Cheese", "Cream Cheese"]],
        ["Unchecked first", [...listOrder[0].filter(name => name !== "Pear"), "Pear", secondDairy, firstDairy]],
      ] as const) {
        await trigger.click();
        await sortBy.selectOption({ label: sort });
        await apply();
        await expect.poll(names).toEqual(expected);
        await expect(categoryHeadings).toHaveText(["Produce", "Dairy"]);
      }
      await trigger.click();
      await dialog.getByLabel("Shopping status").selectOption({ label: "Unchecked" });
      await dialog.getByRole("button", { name: "Dairy", exact: true }).click();
      await sortBy.selectOption({ label: "Z–A" });
      await apply();
      await expect.poll(names).toEqual(["Banana", "Apple"]);

      const banana = page.getByRole("listitem", { name: "Banana", exact: true });
      const bananaId = await banana.getAttribute("data-grocery-item");
      await banana.getByRole("button", { name: "Edit quantity for Banana", exact: true }).click();
      await banana.getByRole("textbox", { name: "Quantity for Banana", exact: true }).fill("3");
      await trigger.click();
      await dialog.getByRole("searchbox").fill("Apple");
      await apply();
      await expect.poll(names).toEqual(["Apple"]);
      await trigger.click();
      await dialog.getByRole("searchbox").clear();
      await apply();
      await expect(banana.getByRole("textbox", { name: "Quantity for Banana", exact: true })).toHaveValue("3");
      await banana.getByRole("button", { name: "Save quantity for Banana", exact: true }).click();
      await expect(banana.getByRole("button", { name: "Edit quantity for Banana", exact: true })).toBeEnabled();
      await page.getByRole("button", { name: "Remove Apple", exact: true }).click();
      await expect.poll(names).toEqual(["Banana"]);
      const after = await load(currentWeek);
      expect(after?.items.find(item => item.id === bananaId)?.quantity).toBe(3);
      expect(after?.totalAmountCentavos).toBe(42500);
      const bananaCheckbox = banana.getByRole("checkbox");
      await expect(bananaCheckbox).toBeEnabled();
      await bananaCheckbox.press("Space");
      await expect(page.getByRole("heading", { name: "No items match your filters" })).toBeVisible();
      await expect(trigger).toBeFocused();

      const refreshButton = page.getByRole("button", { name: "Refresh", exact: true });
      await expect(refreshButton).toBeEnabled();
      const refreshResponse = page.waitForResponse(response => {
        const request = response.request();
        if (request.method() !== "POST") return false;
        const rpc = new URL(response.url()).pathname.split("/").at(-1);
        return shared
          ? rpc === "mutate_cooking_group_week" && request.postDataJSON()?.p_payload?.operation === "refresh"
          : rpc === "regenerate_grocery";
      });
      await refreshButton.press("Enter");
      expect((await refreshResponse).ok()).toBe(true);
      await expect(page.getByText("₱425.00", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "No items match your filters" })).toBeVisible();
    } finally {
      await context.close();
      if (peerAccount) await deleteLocalAccount(peerAccount);
      await deleteLocalAccount(account);
    }
  });
}

test("category suggestions, remembered corrections, moves, reset and lookup recovery", async ({ browser }, info) => {
  const account = await createLocalAccount("category-personal"); await onboard(account, "Category shopper");
  const context = await createAuthenticatedContext(browser, process.env.PLAYWRIGHT_BASE_URL!, account), page = await context.newPage();
  try {
    await page.setViewportSize({ width: info.project.name === "mobile" ? 412 : 1440, height: 930 });
    await page.goto("/grocery");
    const name = page.getByRole("combobox", { name: "Extra grocery item name", exact: true });
    const category = page.getByRole("combobox", { name: "Category", exact: true });
    await checkAddAlignment(page, false, info.project.name === "mobile");
    await name.fill("tomtaoes"); await expect(category).toHaveValue("Produce");
    await page.getByRole("textbox", { name: "Quantity", exact: true }).fill("2");
    await page.getByRole("button", { name: "Add to list", exact: true }).click();
    await expect(page.getByText("2 pcs Tomtaoes added to Produce.", { exact: true })).toBeVisible();
    let row = page.getByRole("listitem", { name: "Tomtaoes", exact: true });
    await expect(row).toHaveAttribute("data-grocery-category", "Produce");
    await expect(row.getByText("Generated", { exact: true })).toHaveCount(0);
    await row.getByRole("button", { name: "Edit quantity for Tomtaoes", exact: true }).click();
    await row.getByRole("combobox", { name: "Category", exact: true }).selectOption("Other");
    await row.getByRole("button", { name: "Save quantity for Tomtaoes", exact: true }).click();
    await expect(page.getByText("2 pcs Tomtaoes moved to Other.", { exact: true })).toBeVisible();
    await expect(row).toHaveAttribute("data-grocery-category", "Other");
    await expect(row.getByRole("button", { name: "Edit quantity for Tomtaoes", exact: true })).toBeFocused();
    await name.fill("tomtaoes"); await expect(category).toHaveValue("Other");
    await expect(page.getByText("Using your saved category", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Use automatic category", exact: true }).click();
    await expect(category).toHaveValue("Produce");
    await page.getByRole("button", { name: "Add to list", exact: true }).click();
    await expect(page.getByText("1 pc Tomtaoes added to Produce.", { exact: true })).toBeVisible();
    await expect(page.getByRole("listitem", { name: "Tomtaoes", exact: true })).toHaveCount(2);
    let lostResponse = false;
    let releaseAdd!: () => void;
    const addPending = new Promise<void>(resolve => { releaseAdd = resolve; });
    await page.route("**/rest/v1/rpc/add_custom_grocery_item", async route => {
      await addPending;
      const response = await route.fetch();
      if (!lostResponse && response.ok()) { lostResponse = true; await route.abort(); }
      else await route.fulfill({ response });
    });
    await name.fill("bananna"); await page.getByRole("button", { name: "Add to list", exact: true }).click();
    const add = page.getByRole("button", { name: "Add to list", exact: true });
    try {
      await expect(add).toBeDisabled();
      await expect(add).toHaveAttribute("aria-busy", "true");
      await expect(add).toHaveText("Add to list");
      await expect(add.locator(".lucide-loader-circle")).toBeVisible();
      await expect(add.locator(".lucide-shopping-cart-plus")).toHaveCount(0);
    } finally { releaseAdd(); }
    await expect(page.getByRole("listitem", { name: "Bananna", exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Add to list", exact: true })).toBeEnabled();
    await expect(add).toHaveAttribute("aria-busy", "false");
    await expect(add.locator(".lucide-shopping-cart-plus")).toBeVisible();
    await page.getByRole("button", { name: "Add to list", exact: true }).click();
    await expect(page.getByText("1 pc Bananna added to Produce.", { exact: true })).toBeVisible();
    await expect(page.getByRole("listitem", { name: "Bananna", exact: true })).toHaveCount(1);
    await page.unroute("**/rest/v1/rpc/add_custom_grocery_item");
    await name.fill("fresh chicken breast"); await expect(category).toHaveValue("Protein");
    await name.fill("chicken seasoning"); await expect(category).toHaveValue("Pantry");
    await name.fill("A very long household item name that should wrap comfortably without moving the category control outside its card");
    await expect(category).toHaveValue("Other");
    const style = await page.addStyleTag({ content: "html { font-size: 200% !important }" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await style.evaluate(element => (element as HTMLStyleElement).remove());
    await name.fill("coconut milk"); await expect(category).toHaveValue("Pantry");
    await page.getByRole("group", { name: "Extra grocery item", exact: true }).screenshot({ path: `output/grocery-categories-${info.project.name}.png` });
    await category.selectOption("Protein");
    await page.route("**/rest/v1/rpc/get_grocery_category_preferences", route => route.abort());
    await page.reload();
    await expect(page.getByText("Saved categories unavailable. Automatic suggestions still work.")).toBeVisible();
    await expect(category).toHaveValue("Protein");
    await page.unroute("**/rest/v1/rpc/get_grocery_category_preferences");
    await page.getByRole("button", { name: "Retry categories" }).click();
    await expect(page.getByText("Saved categories unavailable. Automatic suggestions still work.")).toHaveCount(0);
    row = page.getByRole("listitem", { name: "Tomtaoes", exact: true }).first();
    await row.getByRole("button", { name: "Edit quantity for Tomtaoes", exact: true }).click();
    await row.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
    await row.getByRole("textbox", { name: "Quantity for Tomtaoes", exact: true }).press("Escape");
    await expect(row.getByRole("combobox", { name: "Category", exact: true })).toHaveCount(0);
  } finally { await context.close(); await deleteLocalAccount(account); }
});

test("shared category corrections are reused by another member", async ({ browser }, info) => {
  const a = await createLocalAccount("category-group-a"), b = await createLocalAccount("category-group-b");
  const owner = await onboard(a, "Category Alice"), peer = await onboard(b, "Category Bea");
  const invitation = await owner.group.command({ action: "invite", grocerySharingAcknowledgment: "all-weeks-v1", idempotencyKey: crypto.randomUUID() });
  const review = await peer.group.command({ action: "inspect-pin", pin: invitation.pin! });
  await peer.group.command({ action: "join", grocerySharingAcknowledgment: "all-weeks-v1", pin: invitation.pin!, groupRevision: review.group!.revision, idempotencyKey: crypto.randomUUID() });
  const context = await createAuthenticatedContext(browser, process.env.PLAYWRIGHT_BASE_URL!, a), page = await context.newPage();
  const otherContext = await createAuthenticatedContext(browser, process.env.PLAYWRIGHT_BASE_URL!, b), otherPage = await otherContext.newPage();
  try {
    await page.setViewportSize({ width: info.project.name === "mobile" ? 412 : 1440, height: 930 });
    await page.goto("/grocery");
    const name = page.getByRole("combobox", { name: "Extra grocery item", exact: true });
    await checkAddAlignment(page, true, info.project.name === "mobile");
    let lostResponse = false;
    let releaseAdd!: () => void;
    const addPending = new Promise<void>(resolve => { releaseAdd = resolve; });
    await page.route("**/rest/v1/rpc/mutate_cooking_group_week", async route => {
      await addPending;
      const response = await route.fetch();
      if (!lostResponse && response.ok() && route.request().postDataJSON().p_payload.operation === "add") { lostResponse = true; await route.abort(); }
      else await route.fulfill({ response });
    });
    await name.fill("cocount milk");
    await expect(page.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("Pantry");
    await page.getByRole("textbox", { name: "Extra item quantity", exact: true }).fill("1.5");
    await page.getByRole("combobox", { name: "Extra item unit", exact: true }).selectOption("l");
    await page.getByRole("button", { name: "Add to list", exact: true }).click();
    const add = page.getByRole("button", { name: "Add to list", exact: true });
    try {
      await expect(add).toBeDisabled();
      await expect(add).toHaveAttribute("aria-busy", "true");
      await expect(add).toHaveText("Add to list");
      await expect(add.locator(".lucide-loader-circle")).toBeVisible();
      await expect(add.locator(".lucide-shopping-cart-plus")).toHaveCount(0);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(add.locator(".lucide-loader-circle")).toHaveCSS("animation-name", "none");
    } finally { releaseAdd(); }
    await expect(page.getByRole("listitem", { name: "Cocount milk", exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Add to list", exact: true })).toBeEnabled();
    await expect(add).toHaveAttribute("aria-busy", "false");
    await expect(add.locator(".lucide-shopping-cart-plus")).toBeVisible();
    await page.getByRole("button", { name: "Add to list", exact: true }).click();
    await expect(page.getByText("1.5 L Cocount milk added to Pantry.", { exact: true })).toBeVisible();
    await expect(page.getByRole("listitem", { name: "Cocount milk", exact: true })).toHaveCount(1);
    await page.unroute("**/rest/v1/rpc/mutate_cooking_group_week");
    const row = page.getByRole("listitem", { name: "Cocount milk", exact: true });
    await expect(row.getByText("Added by Category Alice", { exact: true })).toBeVisible();
    await expect(row.getByText("adjusted by you", { exact: true })).toHaveCount(0);
    await row.getByRole("button", { name: "Edit quantity for Cocount milk", exact: true }).click();
    await row.getByRole("combobox", { name: "Category", exact: true }).selectOption("Other");
    const enlarged = await page.addStyleTag({ content: "html { font-size: 200% !important }" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await enlarged.evaluate(element => (element as HTMLStyleElement).remove());
    await row.getByRole("button", { name: "Save quantity for Cocount milk", exact: true }).click();
    await expect(page.getByText("1.5 L Cocount milk moved to Other.", { exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: "Edit quantity for Cocount milk", exact: true })).toBeFocused();
    await otherPage.goto("/grocery");
    await otherPage.getByRole("combobox", { name: "Extra grocery item", exact: true }).fill("cocount milk");
    await expect(otherPage.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("Other");
    await expect(otherPage.getByText("Using the group’s saved category", { exact: true })).toBeVisible();
    const peerRow = otherPage.getByRole("listitem", { name: "Cocount milk", exact: true });
    await expect(peerRow.getByText("Added by Category Alice", { exact: true })).toBeVisible();
    await peerRow.getByRole("button", { name: "Edit quantity for Cocount milk", exact: true }).click();
    await peerRow.getByRole("textbox", { name: "Quantity for Cocount milk", exact: true }).fill("2.5");
    await peerRow.getByRole("button", { name: "Save quantity for Cocount milk", exact: true }).click();
    await expect(peerRow.getByRole("textbox", { name: "Quantity for Cocount milk", exact: true })).toHaveCount(0);
    await expect(peerRow.getByText("Added by Category Alice", { exact: true })).toBeVisible();
  } finally { await context.close(); await otherContext.close(); await deleteLocalAccount(b); await deleteLocalAccount(a); }
});
