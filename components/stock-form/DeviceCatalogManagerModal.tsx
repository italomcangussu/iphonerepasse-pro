import React, { useMemo, useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import Modal from '../ui/Modal';
import { useToast } from '../ui/ToastProvider';
import { useData } from '../../services/dataContext';
import { usePermissions } from '../../contexts/PermissionsContext';
import { useAsyncHandler } from '../../hooks/useAsyncHandler';
import {
  colorNameTaken,
  colorRemovalKeepsModel,
  groupDeviceCatalog,
  modelNameTaken,
  type CatalogColor,
  type CatalogModelGroup
} from './deviceCatalogGroups';

type DeviceCatalogManagerModalProps = {
  open: boolean;
  onClose: () => void;
};

/** O que está sendo renomeado: um modelo (pelas linhas dele) ou uma cor (pela linha). */
type EditTarget = { key: string; value: string };

const modelKey = (group: CatalogModelGroup) => `model:${group.type}:${group.model}`;
const colorKey = (color: CatalogColor) => `color:${color.id}`;

const ICON_BUTTON = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-ios transition-colors disabled:opacity-40';

type RowActionsProps = {
  label: string;
  canEdit: boolean;
  canDelete: boolean;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

const RowActions: React.FC<RowActionsProps> = ({ label, canEdit, canDelete, busy, onEdit, onDelete }) => (
  <div className="flex shrink-0 items-center">
    {canEdit && (
      <button type="button" className={`${ICON_BUTTON} text-brand-500 hover:bg-brand-50 dark:hover:bg-brand-900/20`} aria-label={`Renomear ${label}`} disabled={busy} onClick={onEdit}>
        <Pencil size={16} />
      </button>
    )}
    {canDelete && (
      <button type="button" className={`${ICON_BUTTON} text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20`} aria-label={`Excluir ${label}`} disabled={busy} onClick={onDelete}>
        <Trash2 size={16} />
      </button>
    )}
  </div>
);

type RenameFieldProps = {
  label: string;
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
};

const RenameField: React.FC<RenameFieldProps> = ({ label, value, busy, onChange, onSave, onCancel }) => (
  <form
    className="flex min-w-0 flex-1 items-center gap-1"
    onSubmit={(event) => {
      event.preventDefault();
      event.stopPropagation();
      onSave();
    }}
  >
    <input
      type="text"
      autoFocus
      className="ios-input min-w-0 flex-1"
      aria-label={label}
      value={value}
      disabled={busy}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onCancel();
      }}
    />
    <button type="submit" className={`${ICON_BUTTON} text-green-700 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-900/20`} aria-label="Salvar nome" disabled={busy}>
      <Check size={18} />
    </button>
    <button type="button" className={`${ICON_BUTTON} app-text-muted hover:bg-gray-100 dark:hover:bg-surface-dark-200`} aria-label="Cancelar edição" disabled={busy} onClick={onCancel}>
      <X size={18} />
    </button>
  </form>
);

type CatalogRowProps = {
  isEditing: boolean;
  editValue: string;
  renameLabel: string;
  actionsLabel: string;
  busy: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onEdit: () => void;
  onDelete: () => void;
  children: React.ReactNode;
};

/** Uma linha do catálogo: mostra o nome com as ações, ou o campo de renomear no lugar. */
const CatalogRow: React.FC<CatalogRowProps> = (props) => (
  <div className="flex min-h-11 items-center gap-2">
    {props.isEditing ? (
      <RenameField label={props.renameLabel} value={props.editValue} busy={props.busy} onChange={props.onChange} onSave={props.onSave} onCancel={props.onCancel} />
    ) : (
      <>
        {props.children}
        <RowActions label={props.actionsLabel} canEdit={props.canEdit} canDelete={props.canDelete} busy={props.busy} onEdit={props.onEdit} onDelete={props.onDelete} />
      </>
    )}
  </div>
);

/** Renomeia e exclui os modelos e cores que a loja cadastrou em "Novo dispositivo". */
export const DeviceCatalogManagerModal: React.FC<DeviceCatalogManagerModalProps> = ({ open, onClose }) => {
  const { deviceCatalog, renameDeviceCatalogModel, updateDeviceCatalogColor, removeDeviceCatalogEntries } = useData();
  const { can } = usePermissions();
  const toast = useToast();
  const run = useAsyncHandler();
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => groupDeviceCatalog(deviceCatalog), [deviceCatalog]);
  const canEdit = can('inventory', 'editable');
  const canDelete = can('inventory', 'deletable');

  const save = (action: () => Promise<void>, successMessage: string) =>
    run(async () => {
      await action();
      setEditing(null);
      toast.success(successMessage);
    }, { errorMsg: 'Não foi possível salvar. Tente de novo.', setLoading: setBusy });

  const saveModelName = (group: CatalogModelGroup) => {
    const nextModel = (editing?.value || '').trim();
    if (!nextModel) return toast.error('Informe o nome do modelo.');
    if (nextModel === group.model) return setEditing(null);
    if (modelNameTaken(deviceCatalog, group, nextModel)) return toast.error(`Já existe o modelo "${nextModel}" em ${group.type}.`);
    return save(() => renameDeviceCatalogModel(group.entryIds, nextModel), 'Modelo renomeado.');
  };

  const saveColorName = (group: CatalogModelGroup, color: CatalogColor) => {
    const nextColor = (editing?.value || '').trim();
    if (!nextColor) return toast.error('Informe o nome da cor.');
    if (nextColor === color.color) return setEditing(null);
    if (colorNameTaken(group, color.id, nextColor)) return toast.error(`A cor "${nextColor}" já existe em ${group.model}.`);
    return save(() => updateDeviceCatalogColor(color.id, nextColor), 'Cor renomeada.');
  };

  const deleteModel = async (group: CatalogModelGroup) => {
    const confirmed = await toast.confirm({
      title: 'Excluir modelo',
      description: `"${group.model}" e as cores cadastradas para ele saem da lista de modelos. Aparelhos já cadastrados com esse modelo não mudam.`,
      confirmLabel: 'Excluir modelo',
      variant: 'danger'
    });
    if (!confirmed) return;
    await save(() => removeDeviceCatalogEntries(group.entryIds), 'Modelo excluído.');
  };

  const deleteColor = async (group: CatalogModelGroup, color: CatalogColor) => {
    const confirmed = await toast.confirm({
      title: 'Excluir cor',
      description: `A cor "${color.color}" sai da lista de ${group.model}. Aparelhos já cadastrados com essa cor não mudam.`,
      confirmLabel: 'Excluir cor',
      variant: 'danger'
    });
    if (!confirmed) return;
    const removeColor = colorRemovalKeepsModel(group) === 'delete-row'
      ? () => removeDeviceCatalogEntries([color.id])
      : () => updateDeviceCatalogColor(color.id, '');
    await save(removeColor, 'Cor excluída.');
  };

  const setEditingValue = (value: string) => setEditing((current) => (current ? { ...current, value } : current));

  /** O que toda linha (modelo ou cor) recebe igual: estado de edição e permissões. */
  const rowProps = (key: string, currentName: string) => ({
    isEditing: editing?.key === key,
    editValue: editing?.value ?? '',
    busy,
    canEdit,
    canDelete,
    onChange: setEditingValue,
    onCancel: () => setEditing(null),
    onEdit: () => setEditing({ key, value: currentName })
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Modelos e cores"
      size="md"
      zIndexClass="z-[60]"
      footer={
        <div className="flex justify-end">
          <button type="button" className="ios-button-secondary" onClick={onClose}>Fechar</button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm app-text-muted">
          Aqui ficam os modelos e cores que a loja cadastrou em “Novo dispositivo”. Os modelos e cores de linha da Apple já vêm na lista e não são editáveis.
        </p>

        {groups.length === 0 && (
          <div className="rounded-ios-lg border border-dashed app-border p-4 text-sm app-text-muted">
            A loja ainda não cadastrou nenhum modelo. Use “Novo dispositivo” no cadastro do aparelho para criar o primeiro.
          </div>
        )}

        {!canEdit && !canDelete && groups.length > 0 && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            Seu perfil só pode consultar: editar e excluir dependem da permissão de Estoque.
          </p>
        )}

        <ul className="space-y-2">
          {groups.map((group) => (
            <li key={modelKey(group)} className="rounded-ios-lg border app-border p-2 pl-3">
              <CatalogRow
                {...rowProps(modelKey(group), group.model)}
                renameLabel={`Novo nome do modelo ${group.model}`}
                actionsLabel={`modelo ${group.model}`}
                onSave={() => void saveModelName(group)}
                onDelete={() => void deleteModel(group)}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-ios-subhead font-semibold app-text-primary">{group.model}</p>
                  <p className="text-xs app-text-muted">{group.type}</p>
                </div>
              </CatalogRow>

              {group.colors.length > 0 && (
                <ul className="mt-1 border-t app-border pt-1">
                  {group.colors.map((color) => (
                    <li key={color.id}>
                      <CatalogRow
                        {...rowProps(colorKey(color), color.color)}
                        renameLabel={`Novo nome da cor ${color.color}`}
                        actionsLabel={`cor ${color.color} de ${group.model}`}
                        onSave={() => void saveColorName(group, color)}
                        onDelete={() => void deleteColor(group, color)}
                      >
                        <span className="min-w-0 flex-1 truncate text-sm app-text-secondary">Cor: {color.color}</span>
                      </CatalogRow>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
};
