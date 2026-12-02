-- Pré-trade-in estruturado na reserva: um ou mais aparelhos (modelo, capacidade, cor,
-- valor e ajustes) em trade_in.items. `description` e `value` continuam sendo o resumo
-- (texto e soma), então reservas antigas e a mensagem da loja seguem iguais.
-- Nada aqui é estoque nem lançamento: só a venda concluída no PDV cria o aparelho.
create or replace function private.reservation_trade_in_item(p_item jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_model text := nullif(btrim(coalesce(p_item ->> 'model', '')), '');
  v_value numeric(10,2) := coalesce(nullif(p_item ->> 'value', '')::numeric(10,2), 0);
  v_adjustments jsonb := '[]'::jsonb;
begin
  if v_model is null then
    raise exception 'Informe o aparelho da troca.';
  end if;
  if v_value < 0 then
    raise exception 'Valor da troca invalido.';
  end if;
  if jsonb_typeof(p_item -> 'adjustments') = 'array' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'label', btrim(adjustment ->> 'label'),
             'amount', coalesce(nullif(adjustment ->> 'amount', '')::numeric(10,2), 0)
           ) order by position), '[]'::jsonb)
      into v_adjustments
      from jsonb_array_elements(p_item -> 'adjustments') with ordinality as entry(adjustment, position)
     where nullif(btrim(coalesce(adjustment ->> 'label', '')), '') is not null;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'model', v_model,
    'capacity', nullif(btrim(coalesce(p_item ->> 'capacity', '')), ''),
    'color', nullif(btrim(coalesce(p_item ->> 'color', '')), ''),
    'value', v_value,
    'adjustments', nullif(v_adjustments, '[]'::jsonb)
  ));
end;
$$;

create or replace function public.reservation_payload_trade_in(p_payload jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_trade_in jsonb := p_payload -> 'tradeIn';
  v_description text;
  v_value numeric(10,2);
  v_items jsonb;
begin
  if jsonb_typeof(v_trade_in) is distinct from 'object' then
    return null;
  end if;
  v_description := nullif(btrim(coalesce(v_trade_in ->> 'description', '')), '');

  if jsonb_typeof(v_trade_in -> 'items') = 'array' and jsonb_array_length(v_trade_in -> 'items') > 0 then
    if jsonb_array_length(v_trade_in -> 'items') > 10 then
      raise exception 'Reserva aceita no maximo 10 aparelhos na troca.';
    end if;
    select jsonb_agg(private.reservation_trade_in_item(item) order by position)
      into v_items
      from jsonb_array_elements(v_trade_in -> 'items') with ordinality as entry(item, position);
    select sum((item ->> 'value')::numeric), coalesce(v_description, string_agg(item ->> 'model', ' + ' order by position))
      into v_value, v_description
      from jsonb_array_elements(v_items) with ordinality as entry(item, position);
    return jsonb_build_object('description', v_description, 'value', v_value, 'items', v_items);
  end if;

  v_value := nullif(v_trade_in ->> 'value', '')::numeric(10,2);
  if v_value is not null and v_value < 0 then
    raise exception 'Valor da troca invalido.';
  end if;
  if v_description is null and coalesce(v_value, 0) = 0 then
    return null;
  end if;
  if v_description is null then
    raise exception 'Informe o aparelho da troca.';
  end if;
  return jsonb_build_object('description', v_description, 'value', coalesce(v_value, 0));
end;
$$;

revoke all on function private.reservation_trade_in_item(jsonb) from public;
