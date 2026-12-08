import React, { useState } from 'react';
import { Edit, Plus, Trash2 } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { useData } from '../../services/dataContext';
import { useToast } from '../../components/ui/ToastProvider';
import { useAsyncHandler } from '../../hooks/useAsyncHandler';
import type { FinancialCategory } from '../../types';

type CategoryType = FinancialCategory['type'];
type CategoryDraft = { name: string; type: CategoryType };

const EMPTY_DRAFT: CategoryDraft = { name: '', type: 'OUT' };

const COLUMN_STYLE: Record<CategoryType, { title: string; titleClass: string; dotClass: string }> = {
  IN: { title: 'Entradas (Receitas / Aportes)', titleClass: 'text-emerald-600', dotClass: 'bg-emerald-500' },
  OUT: { title: 'Saídas (Pagamentos / Despesas)', titleClass: 'text-rose-600', dotClass: 'bg-rose-500' },
};

const TYPE_OPTIONS: Array<{ type: CategoryType; label: string; activeClass: string }> = [
  { type: 'IN', label: 'Entrada (+)', activeClass: 'bg-emerald-500 text-white border-emerald-500' },
  { type: 'OUT', label: 'Saída (-)', activeClass: 'bg-rose-500 text-white border-rose-500' },
];

type CategoryColumnProps = {
  type: CategoryType;
  categories: FinancialCategory[];
  onEdit: (category: FinancialCategory) => void;
  onRemove: (category: FinancialCategory) => void;
};

const CategoryColumn: React.FC<CategoryColumnProps> = ({ type, categories, onEdit, onRemove }) => {
  const style = COLUMN_STYLE[type];
  return (
    <div className="space-y-3">
      <h4 className={`text-sm font-semibold ${style.titleClass} uppercase tracking-wider flex items-center gap-2`}>
        <div className={`w-2 h-2 rounded-full ${style.dotClass}`} />
        {style.title}
      </h4>
      <div className="space-y-2">
        {categories.filter(c => c.type === type).map(category => (
          <div
            key={category.id}
            className="flex items-center justify-between p-3 rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 bg-gray-50/50 dark:bg-surface-dark-200/50"
          >
            <span className="font-medium text-gray-900 dark:text-white">{category.name}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onEdit(category)}
                aria-label={`Editar categoria ${category.name}`}
                title={`Editar categoria ${category.name}`}
                className="w-11 h-11 hit-target-44 inline-flex items-center justify-center rounded-ios text-gray-400 hover:text-brand-500 hover:bg-brand-50 dark:hover:bg-brand-900/20 transition-colors"
              >
                <Edit size={16} />
              </button>
              {!category.isDefault && (
                <button
                  type="button"
                  onClick={() => {
                    onRemove(category);
                  }}
                  aria-label={`Remover categoria ${category.name}`}
                  title={`Remover categoria ${category.name}`}
                  className="w-11 h-11 hit-target-44 inline-flex items-center justify-center rounded-ios text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              )}
              {category.isDefault && (
                <span className="text-ios-caption font-bold uppercase text-gray-400 px-2 py-1 border border-gray-200 rounded-ios">Padrão</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

type CategoryFormModalProps = {
  open: boolean;
  isEditing: boolean;
  draft: CategoryDraft;
  onChange: (patch: Partial<CategoryDraft>) => void;
  onClose: () => void;
  onSave: () => void;
};

const CategoryFormModal: React.FC<CategoryFormModalProps> = ({ open, isEditing, draft, onChange, onClose, onSave }) => (
  <Modal
    open={open}
    onClose={onClose}
    title={isEditing ? "Editar Categoria Financeira" : "Nova Categoria Financeira"}
  >
    <div className="space-y-4">
      <div>
        <label className="ios-label">Nome da Categoria</label>
        <input
          type="text"
          className="ios-input"
          placeholder="Ex: Aluguel, Bonus, etc."
          value={draft.name}
          onChange={e => onChange({ name: e.target.value })}
        />
      </div>
      <div>
        <label className="ios-label">Tipo</label>
        <div className="grid grid-cols-2 gap-2">
          {TYPE_OPTIONS.map((option) => (
            <button
              key={option.type}
              onClick={() => onChange({ type: option.type })}
              className={`px-4 py-2 rounded-ios-lg border text-sm font-medium transition-all ${
                draft.type === option.type
                  ? option.activeClass
                  : 'bg-white dark:bg-surface-dark-200 text-gray-700 dark:text-surface-dark-700 border-gray-200 dark:border-surface-dark-300'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <div className="pt-4 flex justify-end gap-3">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-surface-dark-600"
        >
          Cancelar
        </button>
        <button
          onClick={onSave}
          className="ios-button-primary"
        >
          {isEditing ? 'Salvar Alterações' : 'Adicionar'}
        </button>
      </div>
    </div>
  </Modal>
);

const FinanceCategoriesSection: React.FC = () => {
  const { financialCategories, addFinancialCategory, updateFinancialCategory, removeFinancialCategory } = useData();
  const toast = useToast();
  const run = useAsyncHandler();
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [editingCategory, setEditingCategory] = useState<FinancialCategory | null>(null);
  const [newCategory, setNewCategory] = useState<CategoryDraft>(EMPTY_DRAFT);

  const closeModal = () => {
    setIsAddingCategory(false);
    setEditingCategory(null);
    setNewCategory(EMPTY_DRAFT);
  };

  const changeDraft = (patch: Partial<CategoryDraft>) => {
    if (editingCategory) {
      setEditingCategory({ ...editingCategory, ...patch });
    } else {
      setNewCategory(prev => ({ ...prev, ...patch }));
    }
  };

  const saveCategory = async () => {
    const name = (editingCategory ? editingCategory.name : newCategory.name).trim();
    if (!name) {
      toast.error('Informe um nome para a categoria.');
      return;
    }
    try {
      if (editingCategory) {
        await updateFinancialCategory(editingCategory.id, { name, type: editingCategory.type });
        setEditingCategory(null);
        toast.success('Categoria atualizada.');
      } else {
        await addFinancialCategory({ ...newCategory, name, isDefault: false });
        setNewCategory(EMPTY_DRAFT);
        setIsAddingCategory(false);
        toast.success('Categoria adicionada.');
      }
    } catch (e) {
      toast.error((e as { message?: string }).message || 'Erro ao processar categoria.');
    }
  };

  const handleRemoveCategory = async (category: FinancialCategory) => {
    if (category.isDefault) {
      toast.info('Categorias padrão não podem ser removidas.');
      return;
    }

    const confirmed = await toast.confirm({
      title: 'Remover categoria',
      description: `Remover a categoria "${category.name}" impede novos lançamentos com esse nome. Lançamentos antigos continuam preservados.`,
      confirmLabel: 'Remover categoria',
      variant: 'danger',
    });

    if (!confirmed) return;

    await run(async () => {
      await removeFinancialCategory(category.id);
      toast.success('Categoria removida.');
      if (editingCategory?.id === category.id) {
        setEditingCategory(null);
      }
    }, 'Não foi possível remover a categoria.');
  };

  return (
    <div className="space-y-6">
      <div className="ios-card p-5">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white">Categorias Financeiras</h3>
            <p className="text-sm text-gray-500 dark:text-surface-dark-500">Gerencie as categorias de entrada e saída de caixa.</p>
          </div>
          <button
            onClick={() => setIsAddingCategory(true)}
            className="ios-button-primary flex items-center gap-2"
          >
            <Plus size={18} />
            Nova Categoria
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(['IN', 'OUT'] as const).map((type) => (
            <CategoryColumn
              key={type}
              type={type}
              categories={financialCategories}
              onEdit={setEditingCategory}
              onRemove={(category) => void handleRemoveCategory(category)}
            />
          ))}
        </div>
      </div>

      <CategoryFormModal
        open={isAddingCategory || !!editingCategory}
        isEditing={!!editingCategory}
        draft={editingCategory ?? newCategory}
        onChange={changeDraft}
        onClose={closeModal}
        onSave={() => void saveCategory()}
      />
    </div>
  );
};

export default FinanceCategoriesSection;
