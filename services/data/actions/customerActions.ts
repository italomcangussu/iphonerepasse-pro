// Ações de clientes: cadastro (nome sempre em maiúsculas), edição, exclusão e
// o "achar ou criar" usado pelo PDV (CPF > telefone > nome, local e depois remoto).
import type { Customer } from '../../../types';
import { newId } from '../../../utils/id';
import { matchCustomerByPriority } from '../../../utils/debts';
import { isLegacyBirthDateColumnError, toLegacyBirthDateColumn } from '../../../utils/birthday';
import { mapCustomer } from '../mappers';
import type { DataClient, StateSetter } from './types';

/**
 * Grava um registro de cliente; se o banco ainda tiver `birth_date` como `date`
 * (migration day/month não aplicada), repete com o ano neutro em vez de falhar.
 */
async function withLegacyBirthDateRetry<R extends { error: unknown }>(
  row: Record<string, any>,
  run: (row: Record<string, any>) => PromiseLike<R>
): Promise<R> {
  const result = await run(row);
  if (!row.birth_date || !isLegacyBirthDateColumnError(result.error)) return result;
  return run({ ...row, birth_date: toLegacyBirthDateColumn(row.birth_date) });
}

export interface CustomerActionsDeps {
  client: DataClient;
  customers: Customer[];
  setCustomers: StateSetter<Customer[]>;
}

export const createCustomerActions = ({ client, customers, setCustomers }: CustomerActionsDeps) => {
  const addCustomer = async (customer: Customer) => {
    const normalizedName = customer.name.trim().toUpperCase();
    const payload = {
        id: customer.id || newId('cust'),
        name: normalizedName,
        cpf: customer.cpf || null,
        phone: customer.phone,
        alternative_phone: customer.alternativePhone || null,
        email: customer.email,
        birth_date: customer.birthDate || null,
        purchases: customer.purchases,
        total_spent: customer.totalSpent
    };
    const { data, error } = await withLegacyBirthDateRetry(payload, (row) =>
      client.from('customers').insert(row).select().single()
    );
    if (error) throw error;
    if (data) setCustomers(prev => [...prev, mapCustomer(data)]);
  };

  const updateCustomer = async (id: string, updates: Partial<Customer>) => {
    const dbUpdates: any = {};
    if (updates.name) dbUpdates.name = updates.name.trim().toUpperCase();
    if (updates.cpf !== undefined) dbUpdates.cpf = updates.cpf || null;
    if (updates.phone !== undefined) dbUpdates.phone = updates.phone;
    if (updates.alternativePhone !== undefined) dbUpdates.alternative_phone = updates.alternativePhone || null;
    if (updates.email !== undefined) dbUpdates.email = updates.email;
    if (updates.birthDate !== undefined) dbUpdates.birth_date = updates.birthDate || null;
    if (updates.purchases !== undefined) dbUpdates.purchases = updates.purchases;
    if (updates.totalSpent !== undefined) dbUpdates.total_spent = updates.totalSpent;
    
    const { error } = await withLegacyBirthDateRetry(dbUpdates, (row) =>
      client.from('customers').update(row).eq('id', id)
    );
    if (error) throw error;
    const normalizedUpdates = {
      ...updates,
      name: updates.name ? updates.name.trim().toUpperCase() : updates.name
    };
    setCustomers(prev => prev.map(c => c.id === id ? { ...c, ...normalizedUpdates } : c));
  };

  const removeCustomer = async (id: string) => {
      const { error } = await client.from('customers').delete().eq('id', id);
      if (error) throw error;
      setCustomers(prev => prev.filter(c => c.id !== id));
  };

  const findOrCreateCustomer = async (input: Partial<Customer> & { name: string }): Promise<Customer> => {
    const matchedLocal = matchCustomerByPriority(customers, input);
    if (matchedLocal) return matchedLocal;

    const { data: allCustomers, error: allCustomersError } = await client.from('customers').select('*');
    if (allCustomersError) throw allCustomersError;

    const mappedAllCustomers = (allCustomers || []).map(mapCustomer);
    const matchedRemote = matchCustomerByPriority(mappedAllCustomers, input);
    if (matchedRemote) {
      setCustomers(mappedAllCustomers);
      return matchedRemote;
    }

    const payload = {
      id: newId('cust'),
      name: input.name.trim().toUpperCase(),
      cpf: input.cpf || null,
      phone: input.phone || '',
      alternative_phone: input.alternativePhone || null,
      email: input.email || '',
      birth_date: input.birthDate || null,
      purchases: 0,
      total_spent: 0
    };

    const { data: createdCustomer, error: createCustomerError } = await withLegacyBirthDateRetry(payload, (row) =>
      client.from('customers').insert(row).select('*').single()
    );

    if (createCustomerError) throw createCustomerError;

    const mappedCustomer = mapCustomer(createdCustomer);
    setCustomers((prev) => {
      if (prev.some((c) => c.id === mappedCustomer.id)) return prev;
      return [...prev, mappedCustomer];
    });
    return mappedCustomer;
  };

  return { addCustomer, updateCustomer, removeCustomer, findOrCreateCustomer };
};
