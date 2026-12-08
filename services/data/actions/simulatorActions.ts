// Ações da tabela de valores e ajustes de trade-in do simulador.
import type { SimulatorTradeInAdjustment, SimulatorTradeInValue } from '../../../types';
import { mapSimulatorTradeInAdjustment, mapSimulatorTradeInValue } from '../mappers';
import type { DataClient, StateSetter } from './types';

export interface SimulatorActionsDeps {
  client: DataClient;
  setSimulatorTradeInValues: StateSetter<SimulatorTradeInValue[]>;
  setSimulatorTradeInAdjustments: StateSetter<SimulatorTradeInAdjustment[]>;
}

export const createSimulatorActions = ({
  client,
  setSimulatorTradeInValues,
  setSimulatorTradeInAdjustments
}: SimulatorActionsDeps) => {
  const upsertSimulatorTradeInValue = async (
    value: Partial<SimulatorTradeInValue> & Pick<SimulatorTradeInValue, 'model' | 'capacity' | 'baseValue'>
  ): Promise<void> => {
    const payload = {
      ...(value.id ? { id: value.id } : {}),
      model: value.model,
      capacity: value.capacity,
      base_value: value.baseValue,
      is_active: value.isActive ?? true
    };
    const { data, error } = await client
      .from('simulator_trade_in_values')
      .upsert(payload)
      .select('*')
      .single();
    if (error) throw error;
    const mapped = mapSimulatorTradeInValue(data || payload);
    setSimulatorTradeInValues((prev) => (
      prev.some((item) => item.id === mapped.id)
        ? prev.map((item) => (item.id === mapped.id ? mapped : item))
        : [...prev, mapped]
    ));
  };

  const updateSimulatorTradeInValue = async (
    id: string,
    updates: Partial<Omit<SimulatorTradeInValue, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<void> => {
    const payload: Record<string, unknown> = {};
    if (updates.model !== undefined) payload.model = updates.model;
    if (updates.capacity !== undefined) payload.capacity = updates.capacity;
    if (updates.baseValue !== undefined) payload.base_value = updates.baseValue;
    if (updates.isActive !== undefined) payload.is_active = updates.isActive;
    const { error } = await client.from('simulator_trade_in_values').update(payload).eq('id', id);
    if (error) throw error;
    setSimulatorTradeInValues((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)));
  };

  const removeSimulatorTradeInValue = async (id: string): Promise<void> => {
    const { error } = await client.from('simulator_trade_in_values').delete().eq('id', id);
    if (error) throw error;
    setSimulatorTradeInValues((prev) => prev.filter((item) => item.id !== id));
  };

  const upsertSimulatorTradeInAdjustment = async (
    adjustment: Partial<SimulatorTradeInAdjustment> & Pick<SimulatorTradeInAdjustment, 'label' | 'amountDelta'>
  ): Promise<void> => {
    const payload = {
      ...(adjustment.id ? { id: adjustment.id } : {}),
      label: adjustment.label,
      model: adjustment.model || null,
      capacity: adjustment.capacity || null,
      amount_delta: adjustment.amountDelta,
      is_active: adjustment.isActive ?? true
    };
    const { data, error } = await client
      .from('simulator_trade_in_adjustments')
      .upsert(payload)
      .select('*')
      .single();
    if (error) throw error;
    const mapped = mapSimulatorTradeInAdjustment(data || payload);
    setSimulatorTradeInAdjustments((prev) => (
      prev.some((item) => item.id === mapped.id)
        ? prev.map((item) => (item.id === mapped.id ? mapped : item))
        : [...prev, mapped]
    ));
  };

  const updateSimulatorTradeInAdjustment = async (
    id: string,
    updates: Partial<Omit<SimulatorTradeInAdjustment, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<void> => {
    const payload: Record<string, unknown> = {};
    if (updates.label !== undefined) payload.label = updates.label;
    if (updates.model !== undefined) payload.model = updates.model || null;
    if (updates.capacity !== undefined) payload.capacity = updates.capacity || null;
    if (updates.amountDelta !== undefined) payload.amount_delta = updates.amountDelta;
    if (updates.isActive !== undefined) payload.is_active = updates.isActive;
    const { error } = await client.from('simulator_trade_in_adjustments').update(payload).eq('id', id);
    if (error) throw error;
    setSimulatorTradeInAdjustments((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)));
  };

  const removeSimulatorTradeInAdjustment = async (id: string): Promise<void> => {
    const { error } = await client.from('simulator_trade_in_adjustments').delete().eq('id', id);
    if (error) throw error;
    setSimulatorTradeInAdjustments((prev) => prev.filter((item) => item.id !== id));
  };

  return {
    upsertSimulatorTradeInValue,
    updateSimulatorTradeInValue,
    removeSimulatorTradeInValue,
    upsertSimulatorTradeInAdjustment,
    updateSimulatorTradeInAdjustment,
    removeSimulatorTradeInAdjustment
  };
};
