-- Lead só para quem enxerga a loja dele.
-- get_lead_full_data era executável por anon e não checava acesso: com o id do
-- lead (telefone + loja, fácil de adivinhar) qualquer um lia o lead inteiro.
-- update_lead_memory deixava qualquer usuário logado gravar a memória de lead
-- de outra loja ou empresa. As duas passam a exigir service_role (edge
-- functions) ou crm_can_access_store(loja do lead), o mesmo critério de
-- upsert_repasse_commerce_state. Sem acesso, respondem como lead inexistente
-- (não revelam que o lead existe).

begin;

-- O corpo atual de get_lead_full_data vira privado e sem checagem; a função
-- pública checa o acesso e delega. Redefinir o conteúdo = mexer na privada.
alter function public.get_lead_full_data(text) rename to get_lead_full_data_unchecked;
alter function public.get_lead_full_data_unchecked(text) set schema private;
revoke all on function private.get_lead_full_data_unchecked(text) from public, anon, authenticated;

create or replace function private.crm_can_access_lead(p_lead_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.role() = 'service_role'
    or exists (
      select 1
      from public.crm_leads l
      where l.id = p_lead_id
        and public.crm_can_access_store(l.store_id)
    );
$$;
revoke all on function private.crm_can_access_lead(text) from public, anon, authenticated;

create or replace function public.get_lead_full_data(p_lead_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_lead_id is null or btrim(p_lead_id) = '' then
    return jsonb_build_object('success', false, 'error', 'lead_id is required');
  end if;
  if not private.crm_can_access_lead(p_lead_id) then
    return jsonb_build_object('success', false, 'error', 'Lead not found', 'lead_id', p_lead_id);
  end if;
  return private.get_lead_full_data_unchecked(p_lead_id);
end;
$$;
revoke all on function public.get_lead_full_data(text) from public, anon;
grant execute on function public.get_lead_full_data(text) to authenticated, service_role;

create or replace function public.update_lead_memory(
  p_lead_id text,
  p_summary_short text default null,
  p_summary_operational text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead public.crm_leads%rowtype;
begin
  if p_lead_id is null or btrim(p_lead_id) = '' then
    raise exception 'lead_id is required';
  end if;

  if not private.crm_can_access_lead(p_lead_id) then
    raise exception 'Lead not found: %', p_lead_id;
  end if;

  update public.crm_leads
  set
    summary_short = case
      when nullif(btrim(coalesce(p_summary_short, '')), '') is not null then btrim(p_summary_short)
      else summary_short
    end,
    summary_operational = case
      when nullif(btrim(coalesce(p_summary_operational, '')), '') is not null then btrim(p_summary_operational)
      else summary_operational
    end,
    updated_at = now()
  where id = p_lead_id
  returning * into v_lead;

  if v_lead.id is null then
    raise exception 'Lead not found: %', p_lead_id;
  end if;

  return jsonb_build_object(
    'lead_id', v_lead.id,
    'summary_short', v_lead.summary_short,
    'summary_operational', v_lead.summary_operational
  );
end;
$$;
revoke all on function public.update_lead_memory(text, text, text) from public, anon;
grant execute on function public.update_lead_memory(text, text, text) to authenticated, service_role;

commit;
