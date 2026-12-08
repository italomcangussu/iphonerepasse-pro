import React from 'react';
import Modal from '../../components/ui/Modal';
import type { StockItem, StoreLocation } from '../../types';
import { formatDateTimeBRL } from '../../utils/inputMasks';
import { formatCurrency } from './pdvFormat';

type DuplicateImeiModalProps = {
  items: StockItem[];
  stores: StoreLocation[];
  onClose: () => void;
  onDelete: (stockItemId: string) => void;
  onKeep: (stockItemId: string) => void;
};

/** Mais de um registro ativo com o mesmo IMEI/Serial: o operador exclui o incorreto. */
export const DuplicateImeiModal: React.FC<DuplicateImeiModalProps> = ({ items, stores, onClose, onDelete, onKeep }) => (
  <Modal
    open={items.length > 0}
    onClose={onClose}
    title="IMEI/Serial duplicado detectado"
    size="xl"
  >
    <div className="space-y-4">
      <p className="text-sm app-text-secondary">
        Há mais de um registro ativo com o mesmo IMEI/Serial. Exclua o cadastro incorreto e tente adicionar o aparelho novamente.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((item) => (
          <div key={item.id} className="rounded-ios border app-border p-3 space-y-2">
            <div>
              <p className="font-semibold app-text-primary">{item.model} {item.capacity || ''}</p>
              <p className="text-xs app-text-muted">{item.color || 'Sem cor'} • IMEI/Serial {item.imei || '-'}</p>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs app-text-secondary">
              <dt>Condição</dt><dd className="text-right">{item.condition}</dd>
              <dt>Status</dt><dd className="text-right">{item.status}</dd>
              <dt>Loja</dt><dd className="text-right">{stores.find((store) => store.id === item.storeId)?.name || item.storeId || '-'}</dd>
              <dt>Compra</dt><dd className="text-right">R$ {formatCurrency(item.purchasePrice || 0)}</dd>
              <dt>Venda</dt><dd className="text-right">R$ {formatCurrency(item.sellPrice || 0)}</dd>
              <dt>Entrada</dt><dd className="text-right">{formatDateTimeBRL(item.entryDate)}</dd>
            </dl>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="ios-button-secondary text-red-600 border-red-200"
              >
                Excluir este
              </button>
              <button
                type="button"
                onClick={() => onKeep(item.id)}
                className="ios-button-secondary"
              >
                Manter
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  </Modal>
);
