create function private.personal_grocery_recipe_sources(
  p_item public.grocery_items,
  p_week_of date,
  p_group_id uuid
) returns jsonb
language sql stable set search_path = '' as $$
  with latest as (
    select plan.row_id
    from public.meal_plans plan
    where plan.user_id = p_item.user_id and plan.week_of = p_week_of and plan.calendar_active
    order by plan.version desc, plan.row_id desc limit 1
  ), recipes as (
    select distinct meal.app_id as id, meal.name
    from latest
    join public.planned_meals planned on planned.meal_plan_row_id = latest.row_id
    join public.meals meal on meal.row_id = planned.meal_row_id
    cross join lateral private.recipe_cooking_grocery(meal, planned.servings / meal.servings, meal.app_id) ingredient
    where planned.user_id = p_item.user_id and not planned.skipped
      and ingredient.id = p_item.app_id and ingredient.unit = p_item.unit
      and not exists (
        select 1 from public.cooking_assignments assignment
        where assignment.user_id = p_item.user_id and assignment.id = planned.app_id
          and assignment.group_id = private.cooking_group_for(p_item.user_id)
      )
      and (p_group_id is null or (
        meal.archived_at is null and meal.app_id not like 'group-copy-%'
        and (meal.is_system or meal.owner_user_id = p_item.user_id)
      ))
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name, id), '[]'::jsonb)
  from recipes;
$$;

create function public.get_grocery_recipe_sources(p_week_of date, p_item_id text, p_shared boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.require_authenticated();
  selected_group_id uuid;
  group_week_start integer;
  shared_item jsonb;
  source_item public.grocery_items;
  source_week date;
  recipe_sources jsonb;
begin
  if p_week_of is null or nullif(btrim(p_item_id), '') is null or p_shared is null then
    perform private.raise_mutation_error('validation_failed', 'Choose a grocery item and week.');
  end if;

  if not p_shared then
    select item.* into source_item
    from public.grocery_lists list
    join public.grocery_items item on item.grocery_list_row_id = list.row_id
    where list.user_id = caller and list.week_of = p_week_of and list.calendar_active
      and item.user_id = caller and item.app_id = p_item_id and not item.custom_item and not item.removed;
    if not found then return '[]'::jsonb; end if;
    return private.personal_grocery_recipe_sources(source_item, p_week_of, null);
  end if;

  selected_group_id := private.cooking_group_for(caller);
  if selected_group_id is null then return '[]'::jsonb; end if;
  select groups.week_starts_on into group_week_start from public.cooking_groups groups where groups.id = selected_group_id;
  select item.value into shared_item
  from public.cooking_group_weeks week
  cross join lateral jsonb_array_elements(week.grocery->'items') item
  where week.group_id = selected_group_id and week.week_of = p_week_of
    and item.value->>'id' = p_item_id and not coalesce((item.value->>'removed')::boolean, false);
  if not found then return '[]'::jsonb; end if;

  if shared_item->'personalGenerated' = 'true'::jsonb then
    -- A receipt ties the shopping row to its original member and list. The
    -- current membership and consent still govern access to recipe names.
    select item.* into source_item
    from private.grocery_transfers transfer
    join public.grocery_lists list on list.row_id = transfer.source_list_id and list.user_id = transfer.user_id
    join public.grocery_items item on item.grocery_list_row_id = list.row_id and item.user_id = list.user_id
    join private.grocery_sharing sharing on sharing.user_id = list.user_id and sharing.group_id = transfer.group_id
    where transfer.group_id = selected_group_id
      and transfer.source_list_id = (shared_item->>'sourceListId')::bigint
      and list.user_id::text = shared_item->>'sourceOwner' and list.calendar_active
      and private.calendar_week(list.week_of, group_week_start) = p_week_of
      and item.app_id = shared_item->>'sourceItemId' and not item.custom_item and not item.removed
      and sharing.enabled and private.grocery_sharing_active(list.user_id, transfer.group_id);
    if not found then return '[]'::jsonb; end if;
    select list.week_of into source_week from public.grocery_lists list where list.row_id = source_item.grocery_list_row_id;
    return private.personal_grocery_recipe_sources(source_item, source_week, selected_group_id);
  end if;

  if coalesce((shared_item->>'custom')::boolean, false) then return '[]'::jsonb; end if;

  -- Match the same recipe revision, ingredient identity and units used to
  -- reconcile the shared row. The generation summary is a historical record.
  with portions as (
    select assignment->>'recipeId' as recipe_id, (assignment->>'recipeRevision')::integer as revision,
      sum((assignment->>'servings')::numeric) as servings
    from jsonb_array_elements(private.cooking_live_assignments(selected_group_id, p_week_of)) assignment
    where not coalesce((assignment->>'skipped')::boolean, false)
    group by 1, 2
  ), snapshots as (
    select distinct on (assignment.recipe_id, meal.revision)
      assignment.recipe_id, meal.revision, meal as recipe
    from public.cooking_assignments assignment
    join public.meals meal on meal.row_id = assignment.recipe_snapshot_row_id
    where assignment.group_id = selected_group_id
    order by assignment.recipe_id, meal.revision, assignment.generation_id desc
  ), matches as (
    select distinct on (plan.recipe_id) plan.recipe_id as id, (snapshot.recipe).name as name
    from portions plan
    join snapshots snapshot on snapshot.recipe_id = plan.recipe_id and snapshot.revision = plan.revision
    cross join lateral private.recipe_cooking_grocery(snapshot.recipe, ceil(plan.servings / (snapshot.recipe).servings), plan.recipe_id) ingredient
    where p_item_id = case when ingredient.id like 'gi-cook-%' then 'cg-' || ingredient.id
      else 'cg-' || md5(lower(ingredient.name) || ':' || case when ingredient.unit = 'pcs' then 'piece' else 'g' end) end
      and ingredient.unit = shared_item->>'unit' and ingredient.category = shared_item->>'category'
    order by plan.recipe_id, plan.revision desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name, id), '[]'::jsonb)
  into recipe_sources from matches;
  return recipe_sources;
end;
$$;

revoke all on function private.personal_grocery_recipe_sources(public.grocery_items,date,uuid) from public,anon,authenticated,service_role;
revoke all on function public.get_grocery_recipe_sources(date,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.get_grocery_recipe_sources(date,text,boolean) to authenticated;
notify pgrst, 'reload schema';
