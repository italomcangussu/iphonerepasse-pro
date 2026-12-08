// Ações das categorias financeiras. Só dependem do cliente e do setter (ambos
// estáveis), então o provider cria a fábrica uma vez e as identidades não mudam.
import type { FinancialCategory } from '../../../types';
import { newId } from '../../../utils/id';
import { mapFinancialCategory } from '../mappers';
import type { DataClient, StateSetter } from './types';

export interface FinancialCategoryActionsDeps {
  client: DataClient;
  setFinancialCategories: StateSetter<FinancialCategory[]>;
}

export const createFinancialCategoryActions = ({ client, setFinancialCategories }: FinancialCategoryActionsDeps) => {
  const addFinancialCategory = async (category: Omit<FinancialCategory, 'id' | 'createdAt'>) => {
    const id = newId('fcat');
    const { data, error } = await client.from('finance_categories').insert({
      id,
      name: category.name,
      type: category.type,
      is_default: category.isDefault
    }).select().single();
    if (error) throw error;
    if (data) setFinancialCategories(prev => [...prev, mapFinancialCategory(data)]);
  };

  const updateFinancialCategory = async (id: string, updates: Partial<FinancialCategory>) => {
    const dbUpdates: Record<string, unknown> = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.type !== undefined) dbUpdates.type = updates.type;
    if (updates.isDefault !== undefined) dbUpdates.is_default = updates.isDefault;
    const { error } = await client.from('finance_categories').update(dbUpdates).eq('id', id);
    if (error) throw error;
    setFinancialCategories(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const removeFinancialCategory = async (id: string) => {
    const { error } = await client.from('finance_categories').delete().eq('id', id);
    if (error) throw error;
    setFinancialCategories(prev => prev.filter(c => c.id !== id));
  };

  return { addFinancialCategory, updateFinancialCategory, removeFinancialCategory };
};
