-- Link de pagamento: cartão de crédito cobrado à distância, com tabela de taxas própria (1x a 12x).
-- Entra como mais uma "bandeira" do pagamento em cartão (card_brand = 'link'), para reaproveitar
-- o cálculo de taxa, os lançamentos e os relatórios que já existem para o cartão.

create or replace function public.is_valid_link_fee_rates(input jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    jsonb_typeof(input) = 'array'
    and jsonb_array_length(input) = 12
    and not exists (
      select 1
      from jsonb_array_elements(input) as e(value)
      where jsonb_typeof(e.value) <> 'number'
         or (e.value::text)::numeric < 0
         or (e.value::text)::numeric >= 100
    );
$$;

alter table public.card_fee_settings
  add column if not exists link_rates jsonb not null
  default '[4.2, 6.09, 7.01, 7.91, 8.8, 9.67, 12.59, 13.42, 14.25, 15.06, 15.87, 16.66]'::jsonb;

alter table public.card_fee_settings
  drop constraint if exists card_fee_settings_link_rates_check;

alter table public.card_fee_settings
  add constraint card_fee_settings_link_rates_check
  check (public.is_valid_link_fee_rates(link_rates));

alter table public.payment_methods
  drop constraint if exists payment_methods_card_brand_check;

alter table public.payment_methods
  add constraint payment_methods_card_brand_check
  check (card_brand in ('visa_master', 'outras', 'link') or card_brand is null);
