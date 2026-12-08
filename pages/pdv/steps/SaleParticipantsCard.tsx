import React from 'react';
import { User, UserPlus } from 'lucide-react';
import { Combobox } from '../../../components/ui/Combobox';
import type { Customer, Seller, StoreLocation } from '../../../types';
import { getCpfOrCnpjLabel } from '../../../utils/inputMasks';

type Choice = { value: string; onChange: (value: string) => void; error?: string };

type SaleParticipantsCardProps = {
  stores: StoreLocation[];
  sellers: Seller[];
  customers: Customer[];
  store: Choice;
  seller: Choice & { onAddNew?: () => void };
  client: Choice & { onAddNew: () => void };
  commission: { input: string; onChange: (value: string) => void; onBlur: () => void };
};

const ClientPicker: React.FC<Pick<SaleParticipantsCardProps, 'customers' | 'client'>> = ({ customers, client }) => (
  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-start">
    <div className="min-w-0">
      <Combobox
        label="Cliente"
        placeholder="Buscar Cliente..."
        value={client.value}
        onChange={client.onChange}
        options={customers.map((c) => ({
          id: c.id,
          label: c.name,
          subLabel: c.cpf ? `${getCpfOrCnpjLabel(c.cpf)}: ${c.cpf}` : undefined
        }))}
        onAddNew={client.onAddNew}
        addNewLabel="Novo Cliente"
        errorMessage={client.error}
      />
    </div>
    <button
      type="button"
      className="ios-button-secondary mt-6 flex h-11 w-11 shrink-0 items-center justify-center p-0"
      onClick={client.onAddNew}
      title="Cadastrar Cliente"
      aria-label="Cadastrar Cliente"
    >
      <UserPlus size={20} />
    </button>
  </div>
);

const CommissionField: React.FC<SaleParticipantsCardProps['commission']> = ({ input, onChange, onBlur }) => (
  <div className="mt-3 p-3 app-surface-soft rounded-ios-lg">
    <label className="ios-label">Comissão do Vendedor</label>
    <div className="flex items-center gap-3">
      <span className="text-ios-subhead">R$</span>
      <input
        type="text"
        inputMode="decimal"
        className="ios-input w-32 tabular-nums"
        onFocus={(e) => e.target.select()}
        value={input}
        placeholder="0,00"
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
    </div>
  </div>
);

/** Etapa 1: loja, vendedor (com comissão) e cliente da venda. */
export const SaleParticipantsCard: React.FC<SaleParticipantsCardProps> = ({ stores, sellers, customers, store, seller, client, commission }) => (
  <div className="ios-card p-4 md:p-5 lg:p-4">
    <h3 className="text-ios-headline md:text-ios-title-3 font-bold app-text-primary mb-3 lg:mb-2 flex items-center gap-2">
      <User size={20} className="text-brand-500" />
      Loja, Vendedor e Cliente
    </h3>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div>
        <Combobox
          label="Loja"
          placeholder="Selecionar Loja..."
          value={store.value}
          onChange={store.onChange}
          options={stores.map((item) => ({ id: item.id, label: item.name, subLabel: item.city }))}
          errorMessage={store.error}
        />
      </div>
      <div>
        <Combobox
          label="Vendedor"
          placeholder="Buscar Vendedor..."
          value={seller.value}
          onChange={seller.onChange}
          options={sellers.map((s) => ({ id: s.id, label: s.name }))}
          onAddNew={seller.onAddNew}
          addNewLabel="Novo Vendedor"
          errorMessage={seller.error}
        />
      </div>
      <ClientPicker customers={customers} client={client} />
    </div>

    {seller.value && <CommissionField {...commission} />}
  </div>
);
