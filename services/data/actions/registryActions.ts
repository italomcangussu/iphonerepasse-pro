// Ações de cadastros de apoio: vendedores, lojas e catálogo de aparelhos.
import type { DeviceCatalogItem, Seller, StoreLocation } from '../../../types';
import { newId } from '../../../utils/id';
import { mapDeviceCatalogItem, mapSellers } from '../mappers';
import type { DataClient, StateSetter } from './types';

export interface RegistryActionsDeps {
  client: DataClient;
  deviceCatalog: DeviceCatalogItem[];
  setSellers: StateSetter<Seller[]>;
  setStores: StateSetter<StoreLocation[]>;
  setDeviceCatalog: StateSetter<DeviceCatalogItem[]>;
}

export const createRegistryActions = ({
  client,
  deviceCatalog,
  setSellers,
  setStores,
  setDeviceCatalog
}: RegistryActionsDeps) => {
  const addSeller = async (seller: Seller) => {
      const { data, error } = await client.from('sellers').insert({
          id: seller.id || newId('sel'),
          name: seller.name,
          email: seller.email || null,
          auth_user_id: seller.authUserId || null,
          store_id: seller.storeId || null,
          total_sales: seller.totalSales
      }).select().single();
      if (error) {
        console.error('Error adding seller:', error);
        throw error;
      }
      if (data) setSellers(prev => [...prev, mapSellers([data])[0]]);
  };

  const updateSeller = async (id: string, updates: Partial<Seller>) => {
      const dbUpdates: Record<string, unknown> = {};
      if(updates.name !== undefined) dbUpdates.name = updates.name;
      if(updates.email !== undefined) dbUpdates.email = updates.email || null;
      if(updates.authUserId !== undefined) dbUpdates.auth_user_id = updates.authUserId || null;
      if(updates.storeId !== undefined) dbUpdates.store_id = updates.storeId || null;
      if(updates.totalSales !== undefined) dbUpdates.total_sales = updates.totalSales;
      const { error } = await client.from('sellers').update(dbUpdates).eq('id', id);
      if (error) {
        console.error('Error updating seller:', error);
        throw error;
      }
      setSellers(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
  };

  const removeSeller = async (id: string) => {
      const { error } = await client.from('sellers').delete().eq('id', id);
      if (error) {
        console.error('Error removing seller:', error);
        throw error;
      }
      setSellers(prev => prev.filter(s => s.id !== id));
  };

  const addStore = async (store: StoreLocation) => {
      const { data, error } = await client.from('stores').insert({
          id: store.id || newId('st'),
          name: store.name, city: store.city
      }).select().single();
      
      if (error) {
          console.error('Error adding store:', error);
          throw error;
      }
      
      if(data) setStores(prev => [...prev, data]);
  };

   const updateStore = async (id: string, updates: Partial<StoreLocation>) => {
       const { error } = await client.from('stores').update(updates).eq('id', id);
       if (error) {
           console.error('Error updating store:', error);
           throw error;
       }
       setStores(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
   };

   const removeStore = async (id: string) => {
       const { error } = await client.from('stores').delete().eq('id', id);
       if (error) {
           console.error('Error removing store:', error);
           throw error;
       }
       setStores(prev => prev.filter(s => s.id !== id));
   };

  const addDeviceCatalogItem = async (item: Omit<DeviceCatalogItem, 'id'> & { id?: string }): Promise<DeviceCatalogItem> => {
      const normalizedModel = item.model.trim();
      const normalizedColor = (item.color || '').trim();
      if (!normalizedModel) {
        throw new Error('Modelo é obrigatório.');
      }

      const existing = deviceCatalog.find(
        (entry) =>
          entry.type === item.type &&
          entry.model.toLowerCase() === normalizedModel.toLowerCase() &&
          (entry.color || '').toLowerCase() === normalizedColor.toLowerCase()
      );

      if (existing) {
        return existing;
      }

      const { data, error } = await client
        .from('device_catalog')
        .insert({
          id: item.id || newId('dev'),
          type: item.type,
          model: normalizedModel,
          color: normalizedColor
        })
        .select('*')
        .single();

      if (error) {
        console.error('Error adding device catalog item:', error);
        throw error;
      }

      const mapped = mapDeviceCatalogItem(data);
      setDeviceCatalog(prev => [mapped, ...prev]);
      return mapped;
  };

  /** Sem permissão, o banco não acusa erro: só não altera nada. Aqui isso vira mensagem. */
  const assertCatalogRowsChanged = (rows: unknown[] | null, action: string) => {
    if (!rows || rows.length === 0) {
      throw new Error(`Não foi possível ${action}: o cadastro não existe mais ou seu perfil não tem permissão no Estoque.`);
    }
  };

  const toCatalogError = (error: { code?: string; message?: string }) =>
    error.code === '23505' ? new Error('Já existe um cadastro com esse nome.') : error;

  const renameDeviceCatalogModel = async (entryIds: string[], nextModel: string): Promise<void> => {
    const model = nextModel.trim();
    if (!model) throw new Error('Informe o nome do modelo.');

    const { data, error } = await client.from('device_catalog').update({ model }).in('id', entryIds).select('*');
    if (error) throw toCatalogError(error);
    assertCatalogRowsChanged(data, 'renomear o modelo');

    const updated = new Map((data || []).map((row) => [row.id, mapDeviceCatalogItem(row)]));
    setDeviceCatalog(prev => prev.map(entry => updated.get(entry.id) ?? entry));
  };

  const updateDeviceCatalogColor = async (entryId: string, nextColor: string): Promise<void> => {
    const { data, error } = await client
      .from('device_catalog')
      .update({ color: nextColor.trim() })
      .eq('id', entryId)
      .select('*');
    if (error) throw toCatalogError(error);
    assertCatalogRowsChanged(data, 'alterar a cor');

    const mapped = mapDeviceCatalogItem((data || [])[0]);
    setDeviceCatalog(prev => prev.map(entry => (entry.id === entryId ? mapped : entry)));
  };

  const removeDeviceCatalogEntries = async (entryIds: string[]): Promise<void> => {
    const { data, error } = await client.from('device_catalog').delete().in('id', entryIds).select('id');
    if (error) throw error;
    assertCatalogRowsChanged(data, 'excluir');

    const removed = new Set((data || []).map((row) => row.id as string));
    setDeviceCatalog(prev => prev.filter(entry => !removed.has(entry.id)));
  };

  return {
    addSeller, updateSeller, removeSeller, addStore, updateStore, removeStore,
    addDeviceCatalogItem, renameDeviceCatalogModel, updateDeviceCatalogColor, removeDeviceCatalogEntries
  };
};
