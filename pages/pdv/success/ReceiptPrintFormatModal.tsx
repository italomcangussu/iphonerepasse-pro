import React from 'react';
import Modal from '../../../components/ui/Modal';
import type { ReceiptPrintLayout } from '../../../utils/receiptPdf';

type ReceiptPrintFormatModalProps = {
  open: boolean;
  onClose: () => void;
  layout: ReceiptPrintLayout;
  onLayoutChange: (layout: ReceiptPrintLayout) => void;
  onPrint: () => void;
};

const LAYOUT_OPTIONS: Array<{ layout: ReceiptPrintLayout; title: string; description: string }> = [
  {
    layout: '80mm',
    title: '80mm (térmica/cupom)',
    description: 'Layout compacto, fonte monoespaçada e colunas simples para impressora térmica.'
  },
  {
    layout: 'a4',
    title: 'A4 (arquivo/entrega formal)',
    description: 'Modelo com seções detalhadas para salvar em PDF ou imprimir em folha.'
  }
];

export const ReceiptPrintFormatModal: React.FC<ReceiptPrintFormatModalProps> = ({
  open,
  onClose,
  layout,
  onLayoutChange,
  onPrint
}) => (
  <Modal
    open={open}
    onClose={() => onClose()}
    title="Escolher formato de impressão"
    size="md"
    footer={
      <div className="flex justify-end gap-3">
        <button type="button" className="ios-button-secondary" onClick={() => onClose()}>
          Cancelar
        </button>
        <button type="button" className="ios-button-primary" onClick={onPrint}>
          Imprimir agora
        </button>
      </div>
    }
  >
    <div className="space-y-4">
      <p className="text-ios-subhead app-text-secondary">
        Escolha o layout ideal para o comprovante desta venda.
      </p>
      {LAYOUT_OPTIONS.map((option) => (
        <button
          key={option.layout}
          type="button"
          onClick={() => onLayoutChange(option.layout)}
          aria-pressed={layout === option.layout}
          className={`w-full text-left rounded-ios-lg border p-4 transition-colors ${
            layout === option.layout
              ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20'
              : 'app-border'
          }`}
        >
          <p className="font-semibold app-text-primary">{option.title}</p>
          <p className="text-sm app-text-secondary mt-1">
            {option.description}
          </p>
        </button>
      ))}
    </div>
  </Modal>
);
