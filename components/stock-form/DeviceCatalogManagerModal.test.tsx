import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceType } from '../../types';
import { DeviceCatalogManagerModal } from './DeviceCatalogManagerModal';

const renameModel = vi.fn(async () => {});
const updateColor = vi.fn(async () => {});
const removeEntries = vi.fn(async () => {});
const confirm = vi.fn(async () => true);
const toastError = vi.fn();
const permissions = { editable: true, deletable: true };

vi.mock('../../services/dataContext', () => ({
  useData: () => ({
    deviceCatalog: [
      { id: 'c1', type: DeviceType.IPHONE, model: 'iPhone Loja', color: 'Verde' },
      { id: 'c2', type: DeviceType.IPHONE, model: 'iPhone Loja', color: 'Azul' },
      { id: 'c3', type: DeviceType.WATCH, model: 'Garmin Fenix 8', color: 'Preto' }
    ],
    renameDeviceCatalogModel: renameModel,
    updateDeviceCatalogColor: updateColor,
    removeDeviceCatalogEntries: removeEntries
  })
}));
vi.mock('../../contexts/PermissionsContext', () => ({
  usePermissions: () => ({ can: (_key: string, action: 'editable' | 'deletable') => permissions[action] })
}));
vi.mock('../ui/ToastProvider', () => ({
  useToast: () => ({ success: vi.fn(), error: toastError, info: vi.fn(), confirm, dismiss: vi.fn(), clear: vi.fn() })
}));

describe('DeviceCatalogManagerModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.editable = true;
    permissions.deletable = true;
  });

  it('renomeia um modelo em todas as cores dele', async () => {
    const user = userEvent.setup();
    render(<DeviceCatalogManagerModal open onClose={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'Renomear modelo iPhone Loja' }));
    const field = screen.getByLabelText('Novo nome do modelo iPhone Loja');
    await user.clear(field);
    await user.type(field, 'iPhone da Loja{Enter}');

    expect(renameModel).toHaveBeenCalledWith(['c1', 'c2'], 'iPhone da Loja');
  });

  it('não deixa repetir uma cor que o modelo já tem', async () => {
    const user = userEvent.setup();
    render(<DeviceCatalogManagerModal open onClose={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'Renomear cor Verde de iPhone Loja' }));
    const field = screen.getByLabelText('Novo nome da cor Verde');
    await user.clear(field);
    await user.type(field, 'azul{Enter}');

    expect(updateColor).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('A cor "azul" já existe em iPhone Loja.');
  });

  it('exclui o modelo inteiro só depois de confirmar', async () => {
    const user = userEvent.setup();
    confirm.mockResolvedValueOnce(false);
    render(<DeviceCatalogManagerModal open onClose={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'Excluir modelo iPhone Loja' }));
    expect(removeEntries).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Excluir modelo iPhone Loja' }));
    expect(removeEntries).toHaveBeenCalledWith(['c1', 'c2']);
  });

  it('excluir a única cor de um modelo mantém o modelo na lista', async () => {
    const user = userEvent.setup();
    render(<DeviceCatalogManagerModal open onClose={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'Excluir cor Preto de Garmin Fenix 8' }));

    expect(updateColor).toHaveBeenCalledWith('c3', '');
    expect(removeEntries).not.toHaveBeenCalled();
  });

  it('sem permissão de Estoque só consulta', () => {
    permissions.editable = false;
    permissions.deletable = false;
    render(<DeviceCatalogManagerModal open onClose={() => {}} />);

    expect(screen.queryByRole('button', { name: /Renomear/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Excluir/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Seu perfil só pode consultar/)).toBeInTheDocument();
  });
});
