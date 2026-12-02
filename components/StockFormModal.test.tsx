import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StockFormModal } from './StockFormModal';
import { clearAllStockFormDrafts } from './stock-form/stockFormDraftStore';
import { Condition, DeviceType, StockStatus, WarrantyType, type StockItem } from '../types';

const useDataMock = vi.fn();
const uploadImageMock = vi.fn();
const uploadDeviceVideoMock = vi.fn();
const removeImageMock = vi.fn();
const removeImagesMock = vi.fn();
const updateStockItemMock = vi.fn();
const addStockItemMock = vi.fn();

const toastApi = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  confirm: vi.fn().mockResolvedValue(true),
  dismiss: vi.fn(),
  clear: vi.fn(),
};

vi.mock('../services/dataContext', () => ({
  useData: () => useDataMock(),
}));

vi.mock('../components/ui/ToastProvider', () => ({
  useToast: () => toastApi,
}));

vi.mock('../services/storage', () => ({
  MAX_DEVICE_VIDEO_SIZE_BYTES: 50 * 1024 * 1024,
  uploadDeviceVideo: (...args: unknown[]) => uploadDeviceVideoMock(...args),
  uploadImage: (...args: unknown[]) => uploadImageMock(...args),
  removeImage: (...args: unknown[]) => removeImageMock(...args),
  removeImages: (...args: unknown[]) => removeImagesMock(...args),
}));

const baseItem: StockItem = {
  id: 'stk-1',
  type: DeviceType.IPHONE,
  model: 'iPhone 15',
  color: 'Preto',
  hasBox: false,
  capacity: '128 GB',
  imei: '111111111111111',
  condition: Condition.USED,
  status: StockStatus.AVAILABLE,
  batteryHealth: 90,
  storeId: 'store-1',
  purchasePrice: 3000,
  sellPrice: 4200,
  maxDiscount: 0,
  warrantyType: WarrantyType.STORE,
  warrantyEnd: '',
  origin: '',
  notes: '',
  observations: '',
  costs: [],
  photos: [],
  entryDate: '2026-04-17T00:00:00.000Z',
};

describe('StockFormModal photo queue workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearAllStockFormDrafts();

    useDataMock.mockReturnValue({
      addStockItem: addStockItemMock,
      updateStockItem: updateStockItemMock,
      stores: [{ id: 'store-1', name: 'Matriz', city: 'Fortaleza' }],
      addCostHistory: vi.fn(),
      getCostHistoryByModel: vi.fn(() => []),
      addCostToItem: vi.fn(),
      partsInventory: [],
      addPartCostToItem: vi.fn(),
      deviceCatalog: [],
      addDeviceCatalogItem: vi.fn(),
    });
  });

  it('auto-uploads on save and blocks completion when upload fails', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    uploadImageMock.mockRejectedValueOnce(new Error('network'));

    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={onClose}
        draftContext="inventory"
      />
    );

    const galleryInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement | null;
    expect(galleryInput).not.toBeNull();
    const file = new File([new Uint8Array(1024)], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(galleryInput as HTMLInputElement, { target: { files: [file] } });

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    await user.click(screen.getByRole('button', { name: /Salvar Alterações/i }));

    await waitFor(() => expect(uploadImageMock).toHaveBeenCalledTimes(1));

    expect(updateStockItemMock).not.toHaveBeenCalled();
    expect(toastApi.info).toHaveBeenCalledWith('Resolva as fotos com falha para concluir o cadastro.');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('opens the native photo picker directly from the add tile (no intermediate dialogs)', async () => {
    const user = userEvent.setup();

    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    const galleryInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    const clickSpy = vi.spyOn(galleryInput, 'click');

    await user.click(screen.getByRole('button', { name: 'Estado e Fotos' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));

    // Um toque, direto ao seletor nativo do sistema — sem modal de fonte nem
    // folha de pré-permissão no caminho.
    expect(clickSpy).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog', { name: 'Adicionar Fotos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Escolher fotos' })).not.toBeInTheDocument();
  });

  it('shows the iOS camera permission sheet before opening the native camera input', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone');

    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Estado e Fotos' }));

    const cameraInput = document.querySelector('input[capture="environment"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(cameraInput, 'click');

    await user.click(screen.getByRole('button', { name: 'Tirar foto' }));

    expect(screen.getByRole('dialog', { name: 'Abrir câmera' })).toBeInTheDocument();
    expect(clickSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Abrir câmera' }));

    expect(clickSpy).toHaveBeenCalledOnce();
  });

  it('keeps a camera photo queued when the parent refreshes record data while the modal stays open', async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <StockFormModal
        open
        initialData={{ ...baseItem }}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Estado e Fotos' }));

    const cameraInput = document.querySelector('input[capture="environment"]') as HTMLInputElement | null;
    expect(cameraInput).not.toBeNull();
    const file = new File([new Uint8Array(1024)], 'camera.jpg', { type: 'image/jpeg' });
    fireEvent.change(cameraInput as HTMLInputElement, { target: { files: [file] } });

    expect(await screen.findByText('Fila local')).toBeInTheDocument();
    expect(screen.getByText(`1/10`)).toBeInTheDocument();

    rerender(
      <StockFormModal
        open
        initialData={{ ...baseItem, sellPrice: 4300 }}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    expect(screen.getByText('Fila local')).toBeInTheDocument();
    expect(screen.getByText(`1/10`)).toBeInTheDocument();
    expect(screen.getByAltText('Fila local 1')).toBeInTheDocument();
  });

  it('restores a photo-only draft while editing an existing stock item', async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Estado e Fotos' }));

    const cameraInput = document.querySelector('input[capture="environment"]') as HTMLInputElement | null;
    expect(cameraInput).not.toBeNull();
    const file = new File([new Uint8Array(1024)], 'camera-only.jpg', { type: 'image/jpeg' });
    fireEvent.change(cameraInput as HTMLInputElement, { target: { files: [file] } });

    expect(await screen.findByText('Fila local')).toBeInTheDocument();
    expect(screen.getByText('1/10')).toBeInTheDocument();

    unmount();

    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    expect(await screen.findByText('Fila local')).toBeInTheDocument();
    expect(screen.getByText('1/10')).toBeInTheDocument();
    expect(screen.getByAltText('Fila local 1')).toBeInTheDocument();
  });

  it('uploads queued photos manually and moves them to uploaded gallery', async () => {
    const user = userEvent.setup();
    uploadImageMock.mockResolvedValueOnce('https://cdn.test/photo-1.jpg');

    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    const galleryInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement | null;
    expect(galleryInput).not.toBeNull();
    const file = new File([new Uint8Array(1024)], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(galleryInput as HTMLInputElement, { target: { files: [file] } });

    await user.click(screen.getByRole('button', { name: /Próximo/i }));

    await user.click(screen.getByRole('button', { name: /Enviar fotos \(1\)/i }));

    await waitFor(() => expect(uploadImageMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText('Fila local')).not.toBeInTheDocument());
    expect(screen.getByAltText('Foto enviada 1')).toBeInTheDocument();
  });

  it('persists unsaved edits and restores them when the modal is reopened', async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    const observationsInput = screen.getByPlaceholderText(/trocar tela e voltar bateria/i);
    await user.type(observationsInput, 'Trocar bateria depois');

    // Simula o usuário saindo do app: o componente é desmontado sem salvar.
    unmount();

    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    expect(screen.getByText(/Recuperamos as alterações/i)).toBeInTheDocument();

    // A aba ativa também é restaurada, então o campo de observações já aparece.
    expect(screen.getByPlaceholderText(/trocar tela e voltar bateria/i)).toHaveValue(
      'Trocar bateria depois'
    );
  });

  it('discards the restored draft and returns to the original values', async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <StockFormModal
        open
        initialData={{ ...baseItem, observations: 'Original' }}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    const observationsInput = screen.getByPlaceholderText(/trocar tela e voltar bateria/i);
    await user.clear(observationsInput);
    await user.type(observationsInput, 'Rascunho editado');
    unmount();

    render(
      <StockFormModal
        open
        initialData={{ ...baseItem, observations: 'Original' }}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /Descartar alterações/i }));

    expect(screen.queryByText(/Recuperamos as alterações/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    expect(screen.getByPlaceholderText(/trocar tela e voltar bateria/i)).toHaveValue('Original');
  });

  it('removes session-uploaded photos from storage when discarding the draft', async () => {
    const user = userEvent.setup();
    uploadImageMock.mockResolvedValueOnce('https://cdn.test/session-photo.jpg');

    const { unmount } = render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    const galleryInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    const file = new File([new Uint8Array(1024)], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(galleryInput, { target: { files: [file] } });
    await user.click(screen.getByRole('button', { name: /Enviar fotos \(1\)/i }));
    await waitFor(() => expect(screen.getByAltText('Foto enviada 1')).toBeInTheDocument());

    // Sai do app sem salvar e reabre: o rascunho com a foto enviada é recuperado.
    unmount();
    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /Descartar alterações/i }));

    // A foto enviada na sessão (ausente no registro original) sai do storage.
    expect(removeImagesMock).toHaveBeenCalledWith(
      ['https://cdn.test/session-photo.jpg'],
      'device-images'
    );
  });

  it('does not offer recovery when the form is reopened without unsaved changes', async () => {
    const { unmount } = render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    // Abre e fecha sem editar nada — o efeito de persistência grava um rascunho
    // idêntico ao registro original.
    unmount();

    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    expect(screen.queryByText(/Recuperamos as alterações/i)).not.toBeInTheDocument();
  });

  it('keeps fields the user did not touch in sync with the latest record data', async () => {
    const user = userEvent.setup();

    // 1ª sessão: usuário só altera as observações e sai sem salvar.
    const { unmount } = render(
      <StockFormModal
        open
        initialData={{ ...baseItem, observations: 'Original', sellPrice: 4200 }}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    const observationsInput = screen.getByPlaceholderText(/trocar tela e voltar bateria/i);
    await user.clear(observationsInput);
    await user.type(observationsInput, 'Trocar bateria');
    unmount();

    // 2ª sessão: o registro mudou no servidor (novo preço) desde o rascunho.
    render(
      <StockFormModal
        open
        initialData={{ ...baseItem, observations: 'Original', sellPrice: 5000 }}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    // O rascunho é recuperado para o campo editado (a aba "Estado" também é
    // restaurada, então o campo de observações já aparece)...
    expect(screen.getByText(/Recuperamos as alterações/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/trocar tela e voltar bateria/i)).toHaveValue(
      'Trocar bateria'
    );

    // ...mas o preço intocado segue o valor atual do registro (5000), não o
    // valor obsoleto de quando o rascunho foi salvo (4200).
    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    expect(screen.getByDisplayValue('R$ 5.000,00')).toBeInTheDocument();
  });

  it('saves observations as empty when cleared while editing', async () => {
    const user = userEvent.setup();

    render(
      <StockFormModal
        open
        initialData={{ ...baseItem, notes: 'Trocar tela', observations: 'Trocar tela' }}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /Próximo/i }));

    const observationsInput = screen.getByPlaceholderText(/trocar tela e voltar bateria/i);
    await user.clear(observationsInput);

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    await user.click(screen.getByRole('button', { name: /Salvar Alterações/i }));

    await waitFor(() => expect(updateStockItemMock).toHaveBeenCalledTimes(1));
    expect(updateStockItemMock).toHaveBeenCalledWith(
      'stk-1',
      expect.objectContaining({
        notes: '',
        observations: '',
      })
    );
  });

  it('formats acquisition cost as BRL and replaces the initial zero when typing', async () => {
    const user = userEvent.setup();

    render(
      <StockFormModal
        open
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    await user.click(screen.getByRole('button', { name: /Próximo/i }));

    const acquisitionCostInput = screen.getByLabelText(/Custo de Aquisição/i);
    expect(acquisitionCostInput).toHaveValue('R$ 0,00');

    await user.type(acquisitionCostInput, '1');

    expect(acquisitionCostInput).toHaveValue('R$ 0,01');
  });

  it('envia o vídeo escolhido e salva o aparelho com ele', async () => {
    const user = userEvent.setup();
    uploadDeviceVideoMock.mockResolvedValueOnce('https://cdn.test/video-1.mp4');
    updateStockItemMock.mockResolvedValue(undefined);

    render(<StockFormModal open initialData={baseItem} onClose={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    const video = new File([new Uint8Array(1024)], 'aparelho.mp4', { type: 'video/mp4' });
    fireEvent.change(screen.getByTestId('stock-video-input'), { target: { files: [video] } });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Remover vídeo 1' })).toBeInTheDocument());
    expect(uploadDeviceVideoMock).toHaveBeenCalledWith(video);

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    await user.click(screen.getByRole('button', { name: /Salvar|Concluir/i }));

    await waitFor(() => expect(updateStockItemMock).toHaveBeenCalledWith(
      baseItem.id,
      expect.objectContaining({ videos: ['https://cdn.test/video-1.mp4'] })
    ));
  });

  it('recusa vídeo acima do limite sem enviar', async () => {
    const user = userEvent.setup();
    render(<StockFormModal open initialData={baseItem} onClose={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    const video = new File(['x'], 'grande.mp4', { type: 'video/mp4' });
    Object.defineProperty(video, 'size', { value: 51 * 1024 * 1024 });
    fireEvent.change(screen.getByTestId('stock-video-input'), { target: { files: [video] } });

    await waitFor(() => expect(toastApi.info).toHaveBeenCalledWith(expect.stringContaining('acima de 50 MB')));
    expect(uploadDeviceVideoMock).not.toHaveBeenCalled();
  });

  it('prevents duplicate inserts when the save action is clicked twice', async () => {
    const user = userEvent.setup();
    let resolveAdd: (() => void) | undefined;
    addStockItemMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveAdd = resolve;
        })
    );

    render(
      <StockFormModal
        open
        onClose={vi.fn()}
      />
    );

    await user.click(screen.getAllByRole('combobox')[1]);
    await user.click(screen.getByRole('option', { name: 'iPhone 15' }));
    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    await user.click(screen.getAllByRole('radio')[0]);
    await user.click(screen.getByRole('button', { name: /Próximo/i }));
    await user.type(screen.getByLabelText(/Preço de Venda/i), '420000');

    const saveButton = screen.getByRole('button', { name: /Concluir Cadastro/i });
    await user.dblClick(saveButton);

    await waitFor(() => expect(addStockItemMock).toHaveBeenCalledTimes(1));
    expect(saveButton).toBeDisabled();

    resolveAdd?.();
    await waitFor(() => expect(toastApi.success).toHaveBeenCalledWith('Aparelho cadastrado com sucesso!'));
  });

  it('asks toast confirmation and calls onDelete when confirmed', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);

    render(
      <StockFormModal
        open
        initialData={baseItem}
        onClose={vi.fn()}
        onDelete={onDelete}
        draftContext="inventory"
      />
    );

    await user.click(screen.getByRole('button', { name: /^Excluir$/i }));

    expect(toastApi.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'danger',
        confirmLabel: expect.stringMatching(/excluir/i),
      })
    );
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });
});

describe('StockFormModal com dados da troca da reserva', () => {
  it('abre preenchido, sem misturar com o cadastro de outra troca', () => {
    const props = { open: true, onClose: vi.fn(), draftContext: 'pdv-tradein' as const };
    const { unmount } = render(
      <StockFormModal {...props} prefill={{ id: 'stk-a', model: 'iPhone 11', color: 'Preto', capacity: '64 GB', purchasePrice: 1400 }} />
    );
    expect(screen.getByText('iPhone 11')).toBeInTheDocument();
    expect(screen.getByText('Preto')).toBeInTheDocument();
    expect(screen.getByText('64 GB')).toBeInTheDocument();
    unmount();

    render(<StockFormModal {...props} />);
    expect(screen.queryByText('iPhone 11')).not.toBeInTheDocument();
  });
});

describe('StockFormModal repair cost tab', () => {
  const removeCostFromItemMock = vi.fn();
  const addCostToItemMock = vi.fn();

  const itemWithCost: StockItem = {
    ...baseItem,
    costs: [{ id: 'cost-1', description: 'Bateria', amount: 180, date: '2026-09-01T00:00:00.000Z' }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    clearAllStockFormDrafts();
    addCostToItemMock.mockResolvedValue(undefined);
    removeCostFromItemMock.mockResolvedValue(undefined);

    useDataMock.mockReturnValue({
      addStockItem: addStockItemMock,
      updateStockItem: updateStockItemMock,
      stores: [{ id: 'store-1', name: 'Matriz', city: 'Fortaleza' }],
      addCostHistory: vi.fn(),
      getCostHistoryByModel: vi.fn(() => []),
      addCostToItem: addCostToItemMock,
      removeCostFromItem: removeCostFromItemMock,
      partsInventory: [],
      addPartCostToItem: vi.fn(),
      deviceCatalog: [],
      addDeviceCatalogItem: vi.fn(),
    });
  });

  const openFinancialTab = async (item: StockItem) => {
    render(
      <StockFormModal
        open
        initialData={item}
        onClose={vi.fn()}
        draftContext="inventory"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Financeiro/i }));
  };

  it('deletes the cost in the database instead of only hiding it in the form', async () => {
    // Antes, o X so filtrava o estado local e updateStockItem nunca persistia
    // `costs`: o custo reaparecia no proximo carregamento e o operador
    // relancava, criando as duplicatas.
    await openFinancialTab(itemWithCost);

    fireEvent.click(screen.getByRole('button', { name: 'Remover custo Bateria' }));

    await waitFor(() => expect(removeCostFromItemMock).toHaveBeenCalledWith('stk-1', 'cost-1'));
    await waitFor(() => expect(screen.queryByText('Bateria')).not.toBeInTheDocument());
  });

  it('keeps the cost listed when the deletion fails', async () => {
    removeCostFromItemMock.mockRejectedValueOnce(new Error('sem conexao'));
    await openFinancialTab(itemWithCost);

    fireEvent.click(screen.getByRole('button', { name: 'Remover custo Bateria' }));

    await waitFor(() => expect(toastApi.error).toHaveBeenCalledWith('sem conexao'));
    expect(screen.getByText('Bateria')).toBeInTheDocument();
  });

  it('records a single cost when the add button is tapped twice', async () => {
    // Duplo toque no celular inseria duas linhas identicas em menos de 1s.
    let resolveAdd: (() => void) | undefined;
    addCostToItemMock.mockImplementationOnce(() => new Promise<void>((resolve) => {
      resolveAdd = () => resolve();
    }));

    await openFinancialTab(baseItem);
    fireEvent.click(screen.getByRole('button', { name: /Adicionar Custo/i }));
    fireEvent.change(screen.getByPlaceholderText('Descrição (ex: Troca de Tela)'), { target: { value: 'Bateria' } });
    fireEvent.change(screen.getByPlaceholderText('Valor'), { target: { value: '180' } });

    const addButton = screen.getByRole('button', { name: 'Adicionar custo' });
    fireEvent.click(addButton);
    fireEvent.click(addButton);

    expect(addCostToItemMock).toHaveBeenCalledTimes(1);

    resolveAdd?.();
    await waitFor(() => expect(toastApi.success).toHaveBeenCalledWith('Custo adicionado.'));
  });
});
