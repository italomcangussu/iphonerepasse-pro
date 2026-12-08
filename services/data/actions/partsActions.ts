// Ações de custos de aparelho e do estoque de peças (custo manual, histórico de
// custos por modelo, baixa de peça como custo e devolução ao excluir o custo).
import type { CostItem, PartStockItem, StockItem } from '../../../types';
import type { AddPartInput, CostHistoryItem, UpdatePartInput } from '../dataContextTypes';
import { newId } from '../../../utils/id';
import { mapCostHistory, mapPartStockItem } from '../mappers';
import { mapStockItem } from '../stockMappers';
import type { DataClient, LogDataEvent, StateSetter } from './types';

export interface PartsActionsDeps {
  client: DataClient;
  stock: StockItem[];
  costHistory: CostHistoryItem[];
  partsInventory: PartStockItem[];
  setStock: StateSetter<StockItem[]>;
  setCostHistory: StateSetter<CostHistoryItem[]>;
  setPartsInventory: StateSetter<PartStockItem[]>;
  logDataEvent: LogDataEvent;
}

export const createPartsActions = ({
  client,
  stock,
  costHistory,
  partsInventory,
  setStock,
  setCostHistory,
  setPartsInventory,
  logDataEvent
}: PartsActionsDeps) => {
  const addCostHistory = async (model: string, description: string, amount: number) => {
      // Check existing
      const existing = costHistory.find(c => c.model === model && c.description === description);
      
      let error;
      if (existing) {
          const { error: err } = await client.from('cost_history').update({
              amount, count: existing.count + 1, last_used: new Date().toISOString()
          }).eq('id', existing.id);
          error = err;
      } else {
          const { error: err } = await client.from('cost_history').insert({
              id: newId('costh'),
              model, description, amount, count: 1, last_used: new Date().toISOString()
          });
          error = err;
      }
      
      if(!error) {
          // Re-fetch cost history
           const { data } = await client.from('cost_history').select('*');
           if(data) setCostHistory(data.map(mapCostHistory));
      }
  };

  const getCostHistoryByModel = (model: string) => {
      return costHistory.filter(item => item.model === model).sort((a, b) => b.count - a.count);
  };

  const addCostToItem = async (itemId: string, cost: CostItem) => {
      const { error } = await client.from('costs').insert({
          id: cost.id || newId('cost'),
          stock_item_id: itemId, description: cost.description, amount: cost.amount, date: cost.date
      });
      if (error) {
          throw error;
      }

      // Fetch updated stock item
      const { data: newItem, error: stockError } = await client.from('stock_items').select('*, costs(*)').eq('id', itemId).single();
      if (stockError) {
          throw stockError;
      }
      if (newItem) {
          setStock(prev => prev.map(item => item.id === itemId ? mapStockItem(newItem) : item));
          const item = stock.find(i => i.id === itemId);
          if (item) {
              await addCostHistory(item.model, cost.description, cost.amount);
          }
      }
  };

  // Excluir custo precisa chegar ao banco: `updateStockItem` mapeia campo a
  // campo e nunca persistiu `costs`, então remover só do formulário fazia o
  // custo reaparecer no próximo carregamento — e o operador relançava, gerando
  // as duplicatas. A RPC apaga a linha e devolve a peça (quando o custo veio do
  // estoque de peças) na mesma transação.
  const removeCostFromItem = async (itemId: string, costId: string): Promise<void> => {
      const { error } = await client.rpc('remove_stock_item_cost', { p_cost_id: costId });
      if (error) throw error;

      setStock((prev) => prev.map((item) => (
        item.id === itemId
          ? { ...item, costs: (item.costs || []).filter((cost) => cost.id !== costId) }
          : item
      )));

      // A devolução ao estoque de peças acontece no servidor; recarregamos a
      // lista para o saldo da peça refletir na hora (o realtime cobre o caso
      // comum, mas pode estar dormindo no PWA em segundo plano).
      const { data: refreshedParts } = await client
        .from('parts_inventory')
        .select('*')
        .order('name', { ascending: true });
      if (refreshedParts) {
        setPartsInventory(refreshedParts.map(mapPartStockItem));
      }

      logDataEvent('inventory_item_cost_removed', 'Inventory', { itemId, costId });
  };

  const addPart = async (part: AddPartInput): Promise<PartStockItem> => {
      const name = part.name.trim().toUpperCase();
      const quantity = Number(part.quantity);
      const unitCost = Number(part.unitCost);

      if (!name) throw new Error('Informe o nome da peça.');
      if (!Number.isFinite(quantity) || quantity < 0) throw new Error('Quantidade inválida.');
      if (!Number.isFinite(unitCost) || unitCost < 0) throw new Error('Custo unitário inválido.');

      const { data, error } = await client
        .from('parts_inventory')
        .insert({
          id: newId('part'),
          name,
          quantity,
          unit_cost: unitCost
        })
        .select('*')
        .single();

      if (error) throw error;

      const mapped = mapPartStockItem(data);
      setPartsInventory((prev) => [...prev, mapped].sort((a, b) => a.name.localeCompare(b.name)));
      logDataEvent('part_created', 'PartsStock', { partId: mapped.id, quantity: mapped.quantity });
      return mapped;
  };

  const updatePart = async (id: string, updates: UpdatePartInput): Promise<void> => {
      const payload: Record<string, any> = {};
      if (updates.name !== undefined) payload.name = updates.name.trim().toUpperCase();
      if (updates.quantity !== undefined) payload.quantity = Number(updates.quantity);
      if (updates.unitCost !== undefined) payload.unit_cost = Number(updates.unitCost);

      if (payload.quantity !== undefined && (!Number.isFinite(payload.quantity) || payload.quantity < 0)) {
        throw new Error('Quantidade inválida.');
      }
      if (payload.unit_cost !== undefined && (!Number.isFinite(payload.unit_cost) || payload.unit_cost < 0)) {
        throw new Error('Custo unitário inválido.');
      }
      if (payload.name !== undefined && !payload.name) {
        throw new Error('Informe o nome da peça.');
      }

      const { data, error } = await client
        .from('parts_inventory')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error) throw error;

      const mapped = mapPartStockItem(data);
      setPartsInventory((prev) => prev.map((item) => (item.id === id ? mapped : item)).sort((a, b) => a.name.localeCompare(b.name)));
      logDataEvent('part_updated', 'PartsStock', { partId: id });
  };

  const removePart = async (id: string): Promise<void> => {
      const { error } = await client.from('parts_inventory').delete().eq('id', id);
      if (error) throw error;
      setPartsInventory((prev) => prev.filter((item) => item.id !== id));
      logDataEvent('part_removed', 'PartsStock', { partId: id });
  };

  const addPartCostToItem = async (itemId: string, partId: string, quantity: number): Promise<CostItem> => {
      const safeQuantity = Number(quantity);
      if (!Number.isFinite(safeQuantity) || safeQuantity <= 0) {
        throw new Error('Quantidade de peça inválida.');
      }

      const part = partsInventory.find((entry) => entry.id === partId);
      if (!part) throw new Error('Peça não encontrada.');
      if (safeQuantity > part.quantity) throw new Error('Quantidade solicitada maior que o estoque da peça.');

      const amount = Number((part.unitCost * safeQuantity).toFixed(2));
      const costItem: CostItem = {
        id: newId('cost'),
        description: `Peça: ${part.name} x${safeQuantity}`,
        amount,
        date: new Date().toISOString()
      };

      // part_id/part_quantity guardam o vínculo com a peça consumida: sem eles,
      // excluir o custo deixaria a baixa do estoque de peças órfã (adivinhar
      // pela descrição quebra assim que a peça é renomeada).
      const { error: costError } = await client.from('costs').insert({
        id: costItem.id,
        stock_item_id: itemId,
        description: costItem.description,
        amount: costItem.amount,
        date: costItem.date,
        part_id: partId,
        part_quantity: safeQuantity
      });
      if (costError) throw costError;

      const nextQuantity = part.quantity - safeQuantity;
      const { data: updatedPartData, error: partError } = await client
        .from('parts_inventory')
        .update({ quantity: nextQuantity })
        .eq('id', partId)
        .select('*')
        .single();

      if (partError) {
        await client.from('costs').delete().eq('id', costItem.id);
        throw partError;
      }

      const updatedPart = mapPartStockItem(updatedPartData);
      setPartsInventory((prev) => prev.map((item) => (item.id === partId ? updatedPart : item)).sort((a, b) => a.name.localeCompare(b.name)));

      const { data: refreshedItem, error: refreshedItemError } = await client
        .from('stock_items')
        .select('*, costs(*)')
        .eq('id', itemId)
        .single();

      if (refreshedItemError) throw refreshedItemError;
      if (refreshedItem) {
        setStock((prev) => prev.map((item) => (item.id === itemId ? mapStockItem(refreshedItem) : item)));
      }

      const stockItem = stock.find((item) => item.id === itemId);
      if (stockItem) {
        await addCostHistory(stockItem.model, costItem.description, costItem.amount);
      }

      return costItem;
  };

  return {
    addCostHistory,
    getCostHistoryByModel,
    addCostToItem,
    removeCostFromItem,
    addPart,
    updatePart,
    removePart,
    addPartCostToItem
  };
};
