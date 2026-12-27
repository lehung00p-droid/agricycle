-- AgriCycle · Fix circular RLS recursion (42P17) between material_batches and batch_custody_events.
-- Strictly additive & idempotent.

create or replace function public.can_access_batch(p_batch_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.material_batches b
    where b.id = p_batch_id and (
      b.farmer_id = auth.uid()
      or (b.organization_id is not null and public.is_org_member(b.organization_id))
      or public.is_admin()
      or exists (
        select 1 from public.batch_custody_events e
        join public.order_items i on i.id = e.order_item_id
        join public.orders o on o.id = i.order_id
        where e.batch_id = b.id and o.buyer_id = auth.uid()
      )
    )
  );
$$;

revoke all on function public.can_access_batch(uuid) from public, anon;
grant execute on function public.can_access_batch(uuid) to authenticated;

alter policy batches_read on public.material_batches
  using (public.can_access_batch(id));

alter policy custody_read on public.batch_custody_events
  using (public.can_access_batch(batch_id));
