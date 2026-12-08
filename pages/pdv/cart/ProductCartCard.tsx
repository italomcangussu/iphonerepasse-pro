import React from 'react';
import { Link } from 'react-router-dom';
import { Smartphone, Trash2 } from 'lucide-react';
import { Combobox } from '../../../components/ui/Combobox';
import { ObservationsList } from '../../../components/ObservationsList';
import { supportsDeviceRam } from '../../../components/stock-form/stockDeviceOptions';
import { Condition, type StockItem } from '../../../types';
import { filterProductSearchOptions } from '../../../utils/productSearch';
import type { ProductConditionFilter } from '../pdvDraft';
import { formatCurrency } from '../pdvFormat';

type ProductOptions = React.ComponentProps<typeof Combobox>['options'];

export type ProductPickerProps = {
  conditionFilter: ProductConditionFilter;
  onConditionChange: (condition: ProductConditionFilter) => void;
  /** Nome da loja escolhida; vazio = nenhuma loja na etapa 1. */
  storeName: string | null;
  availableCount: number;
  filteredCount: number;
  selectedProductId: string;
  onSelectProduct: (productId: string) => void;
  productOptions: ProductOptions;
  productError?: string;
  onAddToCart: () => void;
};

export type CartListProps = {
  cartItems: StockItem[];
  originalSubtotal: number;
  onRemoveCartItem: (stockItemId: string) => void;
};

const CONDITIONS: ProductConditionFilter[] = [Condition.NEW, Condition.USED];

const ConditionToggle: React.FC<Pick<ProductPickerProps, 'conditionFilter' | 'onConditionChange'>> = ({ conditionFilter, onConditionChange }) => (
  <div className="mb-3">
    <label className="ios-label">Condição</label>
    <div className="grid grid-cols-2 gap-2">
      {CONDITIONS.map((condition) => {
        const isSelected = conditionFilter === condition;
        return (
          <button
            key={condition}
            type="button"
            onClick={() => onConditionChange(condition)}
            className={`ios-button-secondary text-sm ${
              isSelected ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-900/20 dark:text-brand-300' : ''
            }`}
            aria-pressed={isSelected}
          >
            {condition}
          </button>
        );
      })}
    </div>
  </div>
);

const EmptyStockNotice: React.FC<Pick<ProductPickerProps, 'storeName' | 'availableCount' | 'filteredCount' | 'conditionFilter'>> = ({
  storeName,
  availableCount,
  filteredCount,
  conditionFilter
}) => {
  if (storeName === null) {
    return (
      <div className="text-center py-5 space-y-2">
        <p className="text-ios-body app-text-muted">Selecione uma loja na etapa 1 para carregar os aparelhos.</p>
      </div>
    );
  }
  if (availableCount === 0) {
    return (
      <div className="text-center py-5 space-y-2">
        <p className="text-ios-body app-text-muted">Sem estoque disponível nesta loja.</p>
        <Link to="/inventory" className="ios-button-tinted inline-flex">
          Ir para Estoque
        </Link>
      </div>
    );
  }
  if (filteredCount === 0) {
    return (
      <div className="text-center py-5 space-y-2">
        <p className="text-ios-body app-text-muted">Sem aparelhos {conditionFilter.toLowerCase()}s disponíveis nesta loja.</p>
      </div>
    );
  }
  return null;
};

const describeCartItem = (item: StockItem): string =>
  [supportsDeviceRam(item.type) && item.ram ? `${item.ram} RAM` : null, item.capacity || 'Sem capacidade', item.color || 'Sem cor']
    .filter(Boolean)
    .join(' • ');

const CartItemCard: React.FC<{ item: StockItem; position: number; onRemove: (stockItemId: string) => void }> = ({ item, position, onRemove }) => (
  <div className="ios-card p-3 border-2 border-brand-500 bg-brand-50 dark:bg-brand-900/20">
    <div className="flex justify-between items-start gap-3">
      <div className="min-w-0">
        <p className="font-bold app-text-primary text-base">{position}. {item.model}</p>
        <p className="text-sm app-text-muted">{describeCartItem(item)}</p>
        <p className="text-xs app-text-muted mt-1">IMEI/Serial: {item.imei || '-'} • {item.condition}</p>
        <p className="text-xs app-text-muted mt-1">R$ {formatCurrency(item.sellPrice)}</p>
        <ObservationsList raw={item.observations} className="mt-1" />
      </div>
      <button
        type="button"
        onClick={() => onRemove(item.id)}
        className="w-11 h-11 hit-target-44 flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-full transition-colors"
        aria-label={`Remover ${item.model} do carrinho`}
      >
        <Trash2 size={16} />
      </button>
    </div>
  </div>
);

const CartList: React.FC<CartListProps> = ({ cartItems, originalSubtotal, onRemoveCartItem }) => (
  <div className="pt-2 space-y-2">
    <div className="flex items-center justify-between">
      <p className="ios-section-header px-0">Carrinho ({cartItems.length})</p>
      <span className="text-xs app-text-muted">Subtotal R$ {formatCurrency(originalSubtotal)}</span>
    </div>
    {cartItems.length === 0 ? (
      <p className="text-sm app-text-muted">Nenhum aparelho no carrinho.</p>
    ) : (
      <div className="space-y-2">
        {cartItems.map((item, index) => (
          <CartItemCard key={item.id} item={item} position={index + 1} onRemove={onRemoveCartItem} />
        ))}
      </div>
    )}
  </div>
);

/** Etapa 2: escolher aparelhos do estoque da loja e montar o carrinho. */
export const ProductCartCard: React.FC<{ picker: ProductPickerProps; cart: CartListProps }> = ({ picker, cart }) => (
  <div className="ios-card p-4 md:p-5 lg:p-4">
    <h3 className="text-ios-headline md:text-ios-title-3 font-bold app-text-primary mb-3 lg:mb-2 flex items-center gap-2">
      <Smartphone size={20} className="text-brand-500" />
      Produto
    </h3>

    <ConditionToggle {...picker} />

    <div className="space-y-3">
      {picker.storeName !== null && (
        <p className="text-xs app-text-muted">
          Mostrando aparelhos {picker.conditionFilter.toLowerCase()}s disponíveis de {picker.storeName}.
        </p>
      )}
      <div className="space-y-2">
        <Combobox
          label="Produto"
          placeholder="Buscar Produto..."
          searchPlaceholder="Ex.: 13 256 azul, ou o IMEI/Serial"
          value={picker.selectedProductId}
          onChange={picker.onSelectProduct}
          options={picker.productOptions}
          filterOptions={filterProductSearchOptions}
          minSearchChars={2}
          minSearchMessage="Digite ao menos 2 caracteres."
          errorMessage={picker.productError}
          className="min-w-0"
        />
        <button
          type="button"
          onClick={picker.onAddToCart}
          disabled={!picker.selectedProductId}
          className="ios-button-primary w-full disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Adicionar ao carrinho
        </button>
      </div>
      <EmptyStockNotice {...picker} />
      <CartList {...cart} />
    </div>
  </div>
);
