alter table public.children
  add column if not exists garden_coins integer not null default 0 check (garden_coins >= 0),
  add column if not exists garden_items text[] not null default array[]::text[];

create or replace function public.buy_garden_resource(p_child_id uuid, p_resource_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child public.children%rowtype;
  v_cost integer;
  v_required_challenges integer;
  v_completed_challenges integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in as the parent to buy resources.' using errcode = '42501';
  end if;

  select resource.cost, resource.required_challenges
  into v_cost, v_required_challenges
  from (values
    ('sunflower', 3, 1),
    ('berry_bush', 6, 2),
    ('apple_tree', 9, 3),
    ('pumpkin', 8, 5),
    ('wheat', 7, 5)
  ) as resource(id, cost, required_challenges)
  where resource.id = p_resource_id;

  if not found then
    raise exception 'That resource is not available.' using errcode = '22023';
  end if;

  select child.* into v_child
  from public.children as child
  where child.id = p_child_id
    and child.owner_id = auth.uid()
  for update;

  if not found then
    raise exception 'Reader not found.' using errcode = 'P0002';
  end if;

  select count(*) into v_completed_challenges
  from public.practice_sessions as practice
  where practice.child_id = p_child_id
    and practice.owner_id = auth.uid();

  if v_completed_challenges < v_required_challenges then
    raise exception 'Complete more reading challenges to unlock this resource.' using errcode = '23514';
  end if;

  if v_child.garden_coins < v_cost then
    raise exception 'You need more garden coins to buy this resource.' using errcode = '23514';
  end if;

  update public.children
  set garden_coins = garden_coins - v_cost,
      garden_items = array_append(garden_items, p_resource_id)
  where id = p_child_id;
end;
$$;

revoke all on function public.buy_garden_resource(uuid, text) from public, anon;
grant execute on function public.buy_garden_resource(uuid, text) to authenticated;
