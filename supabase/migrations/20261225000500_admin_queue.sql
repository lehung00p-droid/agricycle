-- Read-only projection for authenticated, active administrators. No table grants.
create function public.admin_queue(p_stock boolean,p_search text,p_filter text,p_page int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare needle text := lower(left(trim(coalesce(p_search,'')),80));
  skip_rows int := (least(greatest(p_page,1),100000)-1)*12;
  rows_json jsonb; matches bigint;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  if p_stock then
    with candidates as (
      select r.item_id id,i.order_id,i.title,i.quantity,i.unit,i.updated_at opened_at
      from public.stock_returns r join public.order_items i on i.id=r.item_id
      where r.received_at is null and i.status='cancelled'
        and (needle='' or strpos(lower(i.title),needle)>0 or strpos(i.order_id::text,needle)>0
             or strpos(i.id::text,needle)>0)
    ), page as (select * from candidates order by opened_at,id limit 12 offset skip_rows)
    select (select count(*) from candidates),jsonb_agg(to_jsonb(page) order by opened_at,id) into matches,rows_json from page;
  else
    with candidates as (
      select c.id,c.order_id,c.reason,c.revision,c.opened_at,c.delta::text delta,
        o.total_amount::text due,o.captured_amount::text gross,o.refunded_amount::text refunded,
        d.id decision,d.requested_by=auth.uid() mine,d.evidence,
        o.payment_status<>'paid' and o.total_amount>0 and
          (o.expires_at is null or o.expires_at<=statement_timestamp()) expired
      from public.reconciliation_cases c join public.orders o on o.id=c.order_id
      left join public.allocation_decisions d on d.case_id=c.id and d.revision=c.revision
      where c.resolved_at is null and (p_filter='all' or p_filter='over' and c.delta>0
        or p_filter='under' and c.delta<0 or p_filter='approval' and d.id is not null)
        and (needle='' or strpos(c.order_id::text,needle)>0 or strpos(c.id::text,needle)>0 or exists(
          select 1 from public.payment_receipts r where r.order_id=c.order_id and strpos(lower(r.reference),needle)>0))
    ), page as (select * from candidates order by opened_at,id limit 12 offset skip_rows)
    select (select count(*) from candidates),jsonb_agg(to_jsonb(p)||jsonb_build_object(
      'receipts',coalesce((select jsonb_agg(jsonb_build_object('reference',r.reference,'amount',r.amount::text,
        'disposition',r.disposition,'received',r.received_at,'provider',r.provider) order by r.received_at desc)
        from public.payment_receipts r where r.order_id=p.order_id),'[]'::jsonb),
      'intents',coalesce((select jsonb_agg(jsonb_build_object('code',i.code,'link',i.link_id,
        'state',i.state,'version',i.version,'amount',i.amount::text,'expires',i.expires_at) order by i.version desc)
        from public.payment_intents i where i.order_id=p.order_id),'[]'::jsonb)
    ) order by p.opened_at,p.id) into matches,rows_json from page p;
  end if;
  return jsonb_build_object('items',coalesce(rows_json,'[]'::jsonb),'total',matches,
    'cases',(select count(*) from public.reconciliation_cases where resolved_at is null),
    'approvals',(select count(*) from public.reconciliation_cases c join public.allocation_decisions d
      on d.case_id=c.id and d.revision=c.revision where c.resolved_at is null and d.approved_at is null),
    'returns',(select count(*) from public.stock_returns where received_at is null));
end;
$$;

-- Bind the operator's displayed version to the original Program 1C procedure.
create function public.request_current_allocation(p_case uuid,p_revision integer,p_evidence text)
returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  select o.id into target from public.orders o join public.reconciliation_cases c on c.order_id=o.id
    where c.id=p_case for update of o;
  if not exists(select from public.reconciliation_cases where id=p_case and revision=p_revision
    and resolved_at is null) then raise exception 'STALE_DECISION'; end if;
  if p_evidence is null or p_evidence !~ '^[A-Za-z0-9._/-]{4,80}$' then raise exception 'INVALID_EVIDENCE'; end if;
  return public.request_allocation(target,p_evidence);
end;
$$;
revoke all on function public.admin_queue(boolean,text,text,int),public.request_current_allocation(uuid,int,text) from public,anon;
grant execute on function public.admin_queue(boolean,text,text,int),public.request_current_allocation(uuid,int,text) to authenticated;
