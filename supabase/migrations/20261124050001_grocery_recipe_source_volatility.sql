-- Match the validation and authentication helpers called by the read RPC.
alter function public.get_grocery_recipe_sources(date,text,boolean) volatile;
