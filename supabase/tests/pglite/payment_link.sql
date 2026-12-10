-- Link de pagamento: taxas próprias (12 parcelas) e bandeira 'link' aceita no pagamento em cartão.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;

insert into public.card_fee_settings (id, tenant_id, visa_master_rates, other_rates)
select 'default', private.primary_tenant_id(), to_jsonb(array_fill(1.0, array[18])), to_jsonb(array_fill(2.0, array[18]))
on conflict do nothing;

do $$ begin
  assert (select link_rates from public.card_fee_settings where tenant_id = private.primary_tenant_id())
    = '[4.2, 6.09, 7.01, 7.91, 8.8, 9.67, 12.59, 13.42, 14.25, 15.06, 15.87, 16.66]'::jsonb,
    'taxas padrão do link de pagamento';
end $$;

-- A tabela do link tem exatamente 12 parcelas, com taxas entre 0 e 99,99.
select fab.espera_erro($$update public.card_fee_settings set link_rates = '[1, 2, 3]'$$, 'card_fee_settings_link_rates_check');
select fab.espera_erro($$update public.card_fee_settings set link_rates = to_jsonb(array_fill(100.0, array[12]))$$, 'card_fee_settings_link_rates_check');
select fab.espera_afetadas($$update public.card_fee_settings set link_rates = to_jsonb(array_fill(5.5, array[12]))$$, 1);

-- Bandeira: 'link' entra, valor desconhecido continua barrado.
do $$ begin
  assert (select pg_get_constraintdef(oid) from pg_constraint where conname = 'payment_methods_card_brand_check') like '%link%',
    'bandeira link aceita em payment_methods';
  assert (select pg_get_constraintdef(oid) from pg_constraint where conname = 'payment_methods_card_brand_check') not like '%boleto%',
    'bandeira desconhecida continua fora';
end $$;
