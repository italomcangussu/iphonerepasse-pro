import React from 'react';
import type { FinancialAccount } from '../../../types';
import { CASH_EQUIVALENT_ACCOUNTS } from '../../../utils/financialAccounts';

type EntryAccountSelectProps = {
  id: string;
  value: FinancialAccount;
  onChange: (account: FinancialAccount) => void;
};

/** "Conta de entrada" dos modais de pagamento (Conta Bancária ou Cofre). */
export const EntryAccountSelect: React.FC<EntryAccountSelectProps> = ({ id, value, onChange }) => (
  <>
    <label htmlFor={id} className="ios-label">Conta de entrada</label>
    <select
      id={id}
      className="ios-input"
      value={value}
      onChange={(e) => onChange(e.target.value as FinancialAccount)}
    >
      {CASH_EQUIVALENT_ACCOUNTS.map((account) => (
        <option key={account} value={account}>
          {account}
        </option>
      ))}
    </select>
  </>
);

type NetAmountInputProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
};

/** "Valor líquido para loja": já mascarado como dinheiro (ver mascaras.md). */
export const NetAmountInput: React.FC<NetAmountInputProps> = ({ id, value, onChange }) => (
  <>
    <label htmlFor={id} className="ios-label">Valor líquido para loja</label>
    <input
      id={id}
      type="text"
      role="spinbutton"
      inputMode="decimal"
      className="ios-input tabular-nums font-semibold"
      placeholder="0,00"
      onFocus={(e) => e.target.select()}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  </>
);
