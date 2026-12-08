import React from 'react';
import Modal from '../../../components/ui/Modal';
import { maskDecimalInput, parseDecimalBRL } from '../../../utils/inputMasks';
import { roundCurrency, type DiscountInputType } from '../../../utils/pdvPricing';
import { formatCurrency } from '../pdvFormat';

type DiscountModalProps = {
  open: boolean;
  onClose: () => void;
  onApply: () => void;
  draftType: DiscountInputType;
  onDraftTypeChange: (type: DiscountInputType) => void;
  draftValue: string;
  onDraftValueChange: (value: string) => void;
  negotiatedSubtotal: number;
};

/** Desconto que o rascunho do modal aplicaria sobre o valor negociado. */
export const previewDiscountAmount = (negotiatedSubtotal: number, type: DiscountInputType, input: string): number =>
  type === 'percent'
    ? roundCurrency(negotiatedSubtotal * (parseDecimalBRL(input) / 100))
    : roundCurrency(parseDecimalBRL(input));

const TYPE_OPTIONS: Array<{ type: DiscountInputType; label: string }> = [
  { type: 'amount', label: 'R$' },
  { type: 'percent', label: '%' }
];

export const DiscountModal: React.FC<DiscountModalProps> = ({
  open,
  onClose,
  onApply,
  draftType,
  onDraftTypeChange,
  draftValue,
  onDraftValueChange,
  negotiatedSubtotal
}) => {
  const previewAmount = previewDiscountAmount(negotiatedSubtotal, draftType, draftValue);
  return (
    <Modal
      open={open}
      onClose={() => onClose()}
      title="Aplicar desconto"
      size="sm"
      centered={false}
      onSubmit={onApply}
      footer={
        <div className="flex justify-end gap-3">
          <button type="button" className="ios-button-secondary" onClick={() => onClose()}>
            Cancelar
          </button>
          <button type="submit" className="ios-button-primary">
            Aplicar
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <p id="pdv-discount-type-label" className="ios-label">Tipo de desconto</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="pdv-discount-type-label">
            {TYPE_OPTIONS.map((option) => (
              <button
                key={option.type}
                type="button"
                aria-pressed={draftType === option.type}
                className={`ios-button-secondary text-sm ${draftType === option.type ? 'border-brand-500 text-brand-500' : ''}`}
                onClick={() => onDraftTypeChange(option.type)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="pdv-discount-value" className="ios-label">
            Valor do desconto ({draftType === 'amount' ? 'R$' : '%'})
          </label>
          <input
            id="pdv-discount-value"
            type="text"
            inputMode="decimal"
            className="ios-input tabular-nums font-semibold"
            placeholder="0,00"
            onFocus={(e) => e.target.select()}
            value={draftValue}
            onChange={(event) =>
              onDraftValueChange(
                maskDecimalInput(event.target.value, {
                  maxDecimals: 2,
                  max: draftType === 'percent' ? 100 : undefined,
                })
              )
            }
          />
        </div>
        <div className="rounded-ios-lg app-surface-soft p-3 text-sm space-y-1">
          <div className="flex justify-between app-text-muted">
            <span>Base negociada</span>
            <span>R$ {formatCurrency(negotiatedSubtotal)}</span>
          </div>
          <div className="flex justify-between text-red-600">
            <span>Desconto previsto</span>
            <span>
              - R$ {formatCurrency(previewAmount)}
            </span>
          </div>
          <div className="flex justify-between font-semibold app-text-primary pt-1 border-t app-border">
            <span>Subtotal após desconto</span>
            <span>
              R$ {formatCurrency(Math.max(0, negotiatedSubtotal - previewAmount))}
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
};
