// Rede de caracterização da tela de Configurações: fixa o comportamento atual
// (o que aparece por papel/permissão, o que cada ação chama e quais mensagens
// mostra) antes de fatiar a tela. Comportamentos esquisitos ficam marcados com
// CURRENT BEHAVIOR.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Settings from './Settings';
import { PREVIOUS_VISITED_ITEM_KEY } from '../components/Layout';
import { PERMISSION_DEFINITIONS, type PermissionAction, type PermissionKey } from '../lib/permissions';
import type { AppRole } from '../types';

type PermissionState = Record<PermissionAction, boolean>;
type QueryResult = { data: unknown; error: { message: string } | null };
type CanFn = (key: PermissionKey, action: PermissionAction) => boolean;

const useAuthMock = vi.fn();
const useDataMock = vi.fn();
const usePermissionsMock = vi.fn();
const toggleThemeMock = vi.fn();
const signOutMock = vi.fn();
const refreshDataMock = vi.fn();
const updatePermissionMock = vi.fn();
const addFinancialCategoryMock = vi.fn();
const updateFinancialCategoryMock = vi.fn();
const removeFinancialCategoryMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
const toastInfoMock = vi.fn();
const toastConfirmMock = vi.fn(async () => true);
const updateUserMock = vi.fn();
const getSessionMock = vi.fn();
const adminProvisionUserMock = vi.fn();
const adminUpdateUserMock = vi.fn();
const adminDeleteUserMock = vi.fn();

const queryCalls: unknown[][] = [];
const tableResults: Record<string, QueryResult> = {};

const makeQuery = (table: string) => {
  const chain = {
    select: (...args: unknown[]) => { queryCalls.push([table, 'select', ...args]); return chain; },
    eq: (...args: unknown[]) => { queryCalls.push([table, 'eq', ...args]); return chain; },
    order: (...args: unknown[]) => { queryCalls.push([table, 'order', ...args]); return chain; },
    limit: (...args: unknown[]) => { queryCalls.push([table, 'limit', ...args]); return chain; },
    then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(tableResults[table] ?? { data: [], error: null }).then(resolve, reject),
  };
  return chain;
};

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('../services/dataContext', () => ({
  useData: () => useDataMock(),
}));

vi.mock('../hooks/useDataGroupDemand', () => ({
  useFinanceDemand: () => undefined,
}));

vi.mock('../contexts/PermissionsContext', () => ({
  usePermissions: () => usePermissionsMock(),
}));

vi.mock('../contexts/ThemeContext', () => ({
  useTheme: () => ({ resolvedTheme: 'light', toggleTheme: toggleThemeMock }),
}));

vi.mock('../components/ui/ToastProvider', () => ({
  useToast: () => ({
    success: toastSuccessMock,
    error: toastErrorMock,
    info: toastInfoMock,
    confirm: toastConfirmMock,
    dismiss: vi.fn(),
    clear: vi.fn(),
  }),
}));

vi.mock('../components/pwa/PushOptIn', () => ({
  default: () => <div>push-opt-in</div>,
}));

vi.mock('../services/adminProvision', () => ({
  adminProvisionUser: (...args: unknown[]) => adminProvisionUserMock(...args),
}));

vi.mock('../services/adminManageUser', () => ({
  adminUpdateUser: (...args: unknown[]) => adminUpdateUserMock(...args),
  adminDeleteUser: (...args: unknown[]) => adminDeleteUserMock(...args),
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    from: (table: string) => makeQuery(table),
    auth: {
      updateUser: (...args: unknown[]) => updateUserMock(...args),
      getSession: () => getSessionMock(),
    },
  },
}));

const buildMatrix = (overrides: Partial<Record<AppRole, Partial<Record<PermissionKey, PermissionState>>>> = {}) => {
  const roles: AppRole[] = ['admin', 'manager', 'seller'];
  return Object.fromEntries(
    roles.map((role) => [
      role,
      Object.fromEntries(
        PERMISSION_DEFINITIONS.map((definition) => [
          definition.key,
          overrides[role]?.[definition.key] ?? { visible: true, editable: true, deletable: false },
        ])
      ),
    ])
  );
};

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
};

const ADMIN_USER = {
  id: 'admin-user-id',
  email: 'admin@iphonerepasse.com',
  user_metadata: { full_name: 'Admin Silva', name: 'Admin Silva', phone: '85999998888', avatar: 'x' },
};

const ACCESS_USERS = [
  { user_id: 'admin-user-id', app_role: 'admin', display_name: 'Admin Silva', email: 'admin@iphonerepasse.com', created_at: '2026-01-01' },
  { user_id: 'seller-user-id', app_role: 'seller', display_name: 'Vera Vendedora', email: 'vera@loja.com', created_at: '2026-01-02' },
];

const setAuth = (overrides: Record<string, unknown> = {}) => {
  useAuthMock.mockReturnValue({ user: ADMIN_USER, role: 'admin', signOut: signOutMock, tenant: undefined, ...overrides });
};

const setPermissions = (can: CanFn = () => true, matrix = buildMatrix()) => {
  usePermissionsMock.mockReturnValue({ matrix, updatePermission: updatePermissionMock, can, isLoading: false });
};

const renderSettings = () =>
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <Routes>
        <Route
          path="*"
          element={(
            <>
              <Settings />
              <LocationProbe />
            </>
          )}
        />
      </Routes>
    </MemoryRouter>
  );

const nav = () => screen.getByRole('navigation', { name: 'Seções de configurações' });

const openTab = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
  await user.click(within(nav()).getByRole('button', { name: label }));
};

const usersWereLoaded = () => queryCalls.some(([table]) => table === 'user_access_roles');

beforeEach(() => {
  vi.clearAllMocks();
  queryCalls.length = 0;
  for (const key of Object.keys(tableResults)) delete tableResults[key];
  tableResults.user_access_roles = { data: ACCESS_USERS, error: null };
  window.localStorage.clear();
  toastConfirmMock.mockResolvedValue(true);
  updateUserMock.mockResolvedValue({ data: {}, error: null });
  getSessionMock.mockResolvedValue({ data: { session: { access_token: 'tok-123' } } });
  updatePermissionMock.mockResolvedValue(undefined);
  refreshDataMock.mockResolvedValue(undefined);
  adminProvisionUserMock.mockResolvedValue({});
  adminUpdateUserMock.mockResolvedValue({});
  adminDeleteUserMock.mockResolvedValue({ removedSellerId: null });
  addFinancialCategoryMock.mockResolvedValue(undefined);
  updateFinancialCategoryMock.mockResolvedValue(undefined);
  setAuth();
  setPermissions();
  useDataMock.mockReturnValue({
    stores: [{ id: 'store-1', name: 'Matriz', city: 'Fortaleza' }, { id: 'store-2', name: 'Filial', city: 'Sobral' }],
    refreshData: refreshDataMock,
    sellers: [
      { id: 'seller-1', name: 'Vera Vendedora', storeId: 'store-2', authUserId: 'seller-user-id' },
      { id: 'seller-2', name: 'Paulo Sem Acesso', storeId: 'store-2', authUserId: undefined },
    ],
    financialCategories: [
      { id: 'fcat-in-1', name: 'Servico Tecnico', type: 'IN', isDefault: false, createdAt: '2026-04-01T10:00:00.000Z' },
      { id: 'fcat-out-default', name: 'Fornecedores', type: 'OUT', isDefault: true, createdAt: '2026-04-01T10:00:00.000Z' },
    ],
    addFinancialCategory: addFinancialCategoryMock,
    updateFinancialCategory: updateFinancialCategoryMock,
    removeFinancialCategory: removeFinancialCategoryMock,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const fakeMediaQueryList = (matches: boolean) => ({
  matches,
  media: '',
  onchange: null,
  addListener: () => undefined,
  removeListener: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  dispatchEvent: () => false,
});

describe('Settings — visibilidade por papel e permissão', () => {
  it('sem permissões administrativas mostra só as abas gerais e não carrega usuários', async () => {
    setAuth({ role: 'seller' });
    setPermissions(() => false);
    renderSettings();

    const labels = within(nav()).getAllByRole('button').map((button) => button.getAttribute('aria-label'));
    expect(labels).toEqual(['Central de controle', 'Dispositivo e notificações', 'Privacidade e dados', 'Sobre']);
    expect(within(nav()).queryByText('Administração')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Conta e acesso/ })).not.toBeInTheDocument();
    expect(screen.getByText('Seu perfil não tem acesso.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Perfil da loja/ })).toBeDisabled();
    expect(screen.getByText('Visualize as taxas usadas no PDV.')).toBeInTheDocument();
    expect(screen.getByText(/Perfil atual:/)).toHaveTextContent('Vendedor');
    await act(async () => {});
    expect(usersWereLoaded()).toBe(false);
  });

  it('com todas as permissões mostra as abas na ordem dos grupos e carrega a lista de usuários', async () => {
    renderSettings();

    const labels = within(nav()).getAllByRole('button').map((button) => button.getAttribute('aria-label'));
    expect(labels).toEqual([
      'Central de controle',
      'Dispositivo e notificações',
      'Privacidade e dados',
      'Financeiro',
      'Conta e acesso',
      'Auditoria',
      'Permissões por função',
      'Sobre',
    ]);
    expect(screen.getByText('Configure taxas usadas no PDV.')).toBeInTheDocument();
    await waitFor(() => expect(usersWereLoaded()).toBe(true));
    expect(queryCalls.filter(([table]) => table === 'user_access_roles')).toEqual([
      ['user_access_roles', 'select', 'user_id, app_role, display_name, email, created_at'],
      ['user_access_roles', 'order', 'created_at', { ascending: false }],
    ]);
  });

  it('gerente com auditoria visível carrega usuários, mas não vê a gestão de usuários do app', async () => {
    const user = userEvent.setup();
    setAuth({ role: 'manager' });
    renderSettings();

    await waitFor(() => expect(usersWereLoaded()).toBe(true));
    await openTab(user, 'Conta e acesso');
    expect(screen.getByRole('heading', { name: 'Dados da Conta' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Usuarios do App' })).not.toBeInTheDocument();
  });

  it('mostra o atalho de Empresas só para quem administra empresas e navega para /settings/companies', async () => {
    const user = userEvent.setup();
    setAuth({ tenant: { canCreateTenants: false, tenants: [{ id: 't1', name: 'A', role: 'admin', isPrimary: true }] } });
    renderSettings();

    await user.click(screen.getByRole('button', { name: /Empresas/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/companies');
  });

  it('esconde o atalho de Empresas quando o usuário não é admin de nenhuma empresa', () => {
    setAuth({ tenant: { canCreateTenants: false, tenants: [{ id: 't1', name: 'A', role: 'seller', isPrimary: true }] } });
    renderSettings();
    expect(screen.queryByRole('button', { name: /Empresas/ })).not.toBeInTheDocument();
  });

  it('volta para a central quando a aba ativa deixa de ser permitida', async () => {
    const user = userEvent.setup();
    const { rerender } = renderSettings();
    await openTab(user, 'Financeiro');
    expect(screen.getByRole('heading', { name: 'Categorias Financeiras' })).toBeInTheDocument();

    setPermissions((key) => key !== 'finance');
    rerender(
      <MemoryRouter initialEntries={['/settings']}>
        <Settings />
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Central de controle' })).toBeInTheDocument();
  });
});

describe('Settings — central de controle', () => {
  it('mostra a última visita salva e navega para ela', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(PREVIOUS_VISITED_ITEM_KEY, JSON.stringify({ path: '/inventory', label: 'Estoque' }));
    renderSettings();

    const lastVisit = screen.getByRole('button', { name: /Última visita/ });
    expect(lastVisit).toHaveTextContent('Estoque');
    await user.click(lastVisit);
    expect(screen.getByTestId('location')).toHaveTextContent('/inventory');
  });

  it('ignora última visita que aponta para /settings ou JSON inválido', async () => {
    window.localStorage.setItem(PREVIOUS_VISITED_ITEM_KEY, JSON.stringify({ path: '/settings', label: 'Config' }));
    const first = renderSettings();
    expect(screen.getByRole('button', { name: /Última visita/ })).toHaveTextContent('Nenhuma');
    expect(screen.getByRole('button', { name: /Última visita/ })).toBeDisabled();
    first.unmount();

    window.localStorage.setItem(PREVIOUS_VISITED_ITEM_KEY, '{quebrado');
    renderSettings();
    expect(screen.getByRole('button', { name: /Última visita/ })).toHaveTextContent('Nenhuma');
  });

  it('alterna o tema, abre a aba de dispositivo, navega para perfil/taxas e sai da conta', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByRole('button', { name: /Aparência/ }));
    expect(toggleThemeMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Sair da conta/ }));
    expect(signOutMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Taxas do cartão/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/card-fees');

    await user.click(screen.getByRole('button', { name: /Perfil da loja/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/profile');

    await user.click(screen.getByRole('button', { name: /PWA/ }));
    expect(screen.getByRole('heading', { name: 'Dispositivo e notificações' })).toBeInTheDocument();
  });

  it('os atalhos de administração abrem as abas correspondentes', async () => {
    const user = userEvent.setup();
    renderSettings();
    const adminCard = screen.getAllByText('Administração').find((node) => node.tagName === 'P' && node.closest('.ios-card') && !node.closest('nav'));
    const card = adminCard?.closest('.ios-card') as HTMLElement;

    await user.click(within(card).getByRole('button', { name: /Permissões por função/ }));
    expect(screen.getByRole('heading', { level: 3, name: 'Permissões por função' })).toBeInTheDocument();
  });
});

describe('Settings — conta e senha', () => {
  it('exige email ao salvar os dados da conta', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Conta e acesso');

    await user.clear(screen.getByPlaceholderText('voce@email.com'));
    await user.click(screen.getByRole('button', { name: /Salvar Dados da Conta/ }));

    expect(toastErrorMock).toHaveBeenCalledWith('Informe um email valido.');
    expect(updateUserMock).not.toHaveBeenCalled();
  });

  it('preenche o formulário com os metadados e salva sem trocar o email', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Conta e acesso');

    expect(screen.getByPlaceholderText('Seu nome')).toHaveValue('Admin Silva');
    expect(screen.getByPlaceholderText('(00) 00000-0000')).toHaveValue('(85) 99999-8888');

    await user.clear(screen.getByPlaceholderText('Seu nome'));
    await user.type(screen.getByPlaceholderText('Seu nome'), '  Novo Nome  ');
    await user.click(screen.getByRole('button', { name: /Salvar Dados da Conta/ }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Dados pessoais atualizados.'));
    expect(updateUserMock).toHaveBeenCalledWith({
      data: { full_name: 'Novo Nome', phone: '(85) 99999-8888', name: 'Novo Nome', avatar: 'x' },
    });
  });

  it('envia o novo email e pede confirmação quando o email muda', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Conta e acesso');

    await user.clear(screen.getByPlaceholderText('voce@email.com'));
    await user.type(screen.getByPlaceholderText('voce@email.com'), 'novo@loja.com');
    await user.click(screen.getByRole('button', { name: /Salvar Dados da Conta/ }));

    await waitFor(() =>
      expect(toastSuccessMock).toHaveBeenCalledWith('Dados salvos. Confirme o novo email na sua caixa de entrada.')
    );
    expect(updateUserMock).toHaveBeenCalledWith(expect.objectContaining({ email: 'novo@loja.com' }));
  });

  it('CURRENT BEHAVIOR: erro do Supabase (objeto, não Error) vira a mensagem genérica', async () => {
    const user = userEvent.setup();
    updateUserMock.mockResolvedValueOnce({ data: null, error: { message: 'email já usado' } });
    renderSettings();
    await openTab(user, 'Conta e acesso');

    await user.click(screen.getByRole('button', { name: /Salvar Dados da Conta/ }));
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('Nao foi possivel salvar os dados da conta.'));
  });

  it('valida a nova senha antes de enviar', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Conta e acesso');
    const submit = screen.getByRole('button', { name: 'Atualizar Senha' });

    await user.click(submit);
    expect(toastErrorMock).toHaveBeenLastCalledWith('Preencha a nova senha e a confirmacao.');

    await user.type(screen.getByPlaceholderText('Minimo 6 caracteres'), '123');
    await user.type(screen.getByPlaceholderText('Repita a nova senha'), '123');
    await user.click(submit);
    expect(toastErrorMock).toHaveBeenLastCalledWith('A senha deve ter no minimo 6 caracteres.');

    await user.type(screen.getByPlaceholderText('Minimo 6 caracteres'), '456');
    await user.type(screen.getByPlaceholderText('Repita a nova senha'), '999');
    await user.click(submit);
    expect(toastErrorMock).toHaveBeenLastCalledWith('A confirmacao de senha nao confere.');
    expect(updateUserMock).not.toHaveBeenCalled();
  });

  it('atualiza a senha e limpa os campos', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Conta e acesso');

    await user.type(screen.getByPlaceholderText('Minimo 6 caracteres'), 'segredo1');
    await user.type(screen.getByPlaceholderText('Repita a nova senha'), 'segredo1');
    await user.click(screen.getByRole('button', { name: 'Atualizar Senha' }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Senha atualizada com sucesso.'));
    expect(updateUserMock).toHaveBeenCalledWith({ password: 'segredo1' });
    expect(screen.getByPlaceholderText('Minimo 6 caracteres')).toHaveValue('');
    expect(screen.getByPlaceholderText('Repita a nova senha')).toHaveValue('');
  });
});

describe('Settings — usuários do app (admin)', () => {
  const openAccounts = async (user: ReturnType<typeof userEvent.setup>) => {
    renderSettings();
    await openTab(user, 'Conta e acesso');
    await screen.findByText('vera@loja.com');
  };

  const rowOf = (email: string) =>
    screen.getAllByText(email).map((node) => node.closest('div.border')).find(Boolean) as HTMLElement;

  it('lista usuários com o papel e bloqueia remover a própria conta', async () => {
    const user = userEvent.setup();
    await openAccounts(user);

    const selfRow = rowOf('admin@iphonerepasse.com');
    expect(within(selfRow).getByText('Admin')).toBeInTheDocument();
    expect(within(selfRow).getByRole('button', { name: /Remover/ })).toBeDisabled();
    expect(within(selfRow).getByRole('button', { name: /Remover/ })).toHaveAttribute('title', 'Nao e permitido remover a propria conta.');
    expect(within(rowOf('vera@loja.com')).getByText('Vendedor')).toBeInTheDocument();
  });

  it('mostra estado vazio e mensagem de erro ao falhar o carregamento', async () => {
    const user = userEvent.setup();
    tableResults.user_access_roles = { data: null, error: { message: 'rls' } };
    renderSettings();
    await openTab(user, 'Conta e acesso');

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('Nao foi possivel carregar usuarios.'));
    expect(screen.getByText('Nenhum usuario encontrado.')).toBeInTheDocument();
  });

  it('valida e cria usuário vendedor com loja, recarregando a lista e os dados', async () => {
    const user = userEvent.setup();
    await openAccounts(user);
    await user.click(screen.getByRole('button', { name: /Criar usuario/ }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: 'Criar usuario' });

    await user.click(submit);
    expect(toastErrorMock).toHaveBeenLastCalledWith('Informe o nome do usuario.');

    await user.type(within(dialog).getByPlaceholderText('Nome completo'), 'Ana');
    await user.click(submit);
    expect(toastErrorMock).toHaveBeenLastCalledWith('Informe o email de acesso.');

    await user.type(within(dialog).getByPlaceholderText('usuario@empresa.com'), 'ana@loja.com');
    await user.type(within(dialog).getByPlaceholderText('Minimo 6 caracteres'), '12345');
    await user.click(submit);
    expect(toastErrorMock).toHaveBeenLastCalledWith('A senha deve ter no minimo 6 caracteres.');
    expect(adminProvisionUserMock).not.toHaveBeenCalled();

    await user.type(within(dialog).getByPlaceholderText('Minimo 6 caracteres'), '6');
    const selects = within(dialog).getAllByRole('combobox');
    await user.selectOptions(selects[2], 'store-1');
    const loadsBefore = queryCalls.filter(([table, op]) => table === 'user_access_roles' && op === 'select').length;
    await user.click(submit);

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Usuario criado com sucesso.'));
    expect(adminProvisionUserMock).toHaveBeenCalledWith({
      name: 'Ana',
      email: 'ana@loja.com',
      password: '123456',
      role: 'seller',
      storeId: 'store-1',
      sellerId: undefined,
    });
    expect(refreshDataMock).toHaveBeenCalled();
    expect(queryCalls.filter(([table, op]) => table === 'user_access_roles' && op === 'select').length).toBe(loadsBefore + 1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('vincular vendedor existente preenche nome e loja; só lista vendedores sem acesso', async () => {
    const user = userEvent.setup();
    await openAccounts(user);
    await user.click(screen.getByRole('button', { name: /Criar usuario/ }));
    const dialog = await screen.findByRole('dialog');
    const sellerSelect = within(dialog).getAllByRole('combobox')[1];

    expect(within(sellerSelect).queryByRole('option', { name: 'Vera Vendedora' })).not.toBeInTheDocument();
    await user.selectOptions(sellerSelect, 'seller-2');

    expect(within(dialog).getByPlaceholderText('Nome completo')).toHaveValue('Paulo Sem Acesso');
    expect(within(dialog).getAllByRole('combobox')[2]).toHaveValue('store-2');

    await user.type(within(dialog).getByPlaceholderText('usuario@empresa.com'), 'paulo@loja.com');
    await user.type(within(dialog).getByPlaceholderText('Minimo 6 caracteres'), '123456');
    await user.click(within(dialog).getByRole('button', { name: 'Criar usuario' }));

    await waitFor(() =>
      expect(adminProvisionUserMock).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Paulo Sem Acesso', role: 'seller', storeId: 'store-2', sellerId: 'seller-2' })
      )
    );
  });

  it('usuário admin é criado sem loja e sem vendedor (campos somem)', async () => {
    const user = userEvent.setup();
    await openAccounts(user);
    await user.click(screen.getByRole('button', { name: /Criar usuario/ }));
    const dialog = await screen.findByRole('dialog');

    await user.selectOptions(within(dialog).getAllByRole('combobox')[0], 'admin');
    expect(within(dialog).getAllByRole('combobox')).toHaveLength(1);
    await user.type(within(dialog).getByPlaceholderText('Nome completo'), 'Chefe');
    await user.type(within(dialog).getByPlaceholderText('usuario@empresa.com'), 'chefe@loja.com');
    await user.type(within(dialog).getByPlaceholderText('Minimo 6 caracteres'), '123456');
    await user.click(within(dialog).getByRole('button', { name: 'Criar usuario' }));

    await waitFor(() =>
      expect(adminProvisionUserMock).toHaveBeenCalledWith({
        name: 'Chefe', email: 'chefe@loja.com', password: '123456', role: 'admin', storeId: undefined, sellerId: undefined,
      })
    );
  });

  it('edita usuário com a loja do vendedor vinculado', async () => {
    const user = userEvent.setup();
    await openAccounts(user);
    await user.click(within(rowOf('vera@loja.com')).getByRole('button', { name: /Editar/ }));
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByPlaceholderText('Nome completo')).toHaveValue('Vera Vendedora');
    expect(within(dialog).getAllByRole('combobox')[1]).toHaveValue('store-2');

    await user.clear(within(dialog).getByPlaceholderText('Nome completo'));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alteracoes' }));
    expect(toastErrorMock).toHaveBeenLastCalledWith('Informe o nome do usuario.');

    await user.type(within(dialog).getByPlaceholderText('Nome completo'), ' Vera V ');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alteracoes' }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Usuario atualizado com sucesso.'));
    expect(adminUpdateUserMock).toHaveBeenCalledWith({
      userId: 'seller-user-id', name: 'Vera V', email: 'vera@loja.com', role: 'seller', storeId: 'store-2',
    });
    expect(refreshDataMock).toHaveBeenCalled();
  });

  it('remove usuário após confirmação, com mensagem quando o vendedor também sai', async () => {
    const user = userEvent.setup();
    adminDeleteUserMock.mockResolvedValueOnce({ removedSellerId: 'seller-1' });
    await openAccounts(user);

    await user.click(within(rowOf('vera@loja.com')).getByRole('button', { name: /Remover/ }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Usuario e vendedor vinculado removidos com sucesso.'));
    expect(toastConfirmMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'Remover Usuario', variant: 'danger', confirmLabel: 'Remover' }));
    expect(adminDeleteUserMock).toHaveBeenCalledWith({ userId: 'seller-user-id' });
  });

  it('remove usuário sem vendedor vinculado e não remove se cancelar', async () => {
    const user = userEvent.setup();
    await openAccounts(user);

    toastConfirmMock.mockResolvedValueOnce(false);
    await user.click(within(rowOf('vera@loja.com')).getByRole('button', { name: /Remover/ }));
    await waitFor(() => expect(toastConfirmMock).toHaveBeenCalledTimes(1));
    expect(adminDeleteUserMock).not.toHaveBeenCalled();

    await user.click(within(rowOf('vera@loja.com')).getByRole('button', { name: /Remover/ }));
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Usuario removido com sucesso.'));
  });

  it('erro ao remover mostra a mensagem do erro', async () => {
    const user = userEvent.setup();
    adminDeleteUserMock.mockRejectedValueOnce(new Error('sem permissão'));
    await openAccounts(user);

    await user.click(within(rowOf('vera@loja.com')).getByRole('button', { name: /Remover/ }));
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('sem permissão'));
  });
});

describe('Settings — auditoria', () => {
  const LOGS = [
    { id: 1, user_id: 'seller-user-id', user_email: 'vera@loja.com', app_role: 'seller', category: 'vendas', action: 'Venda criada', screen: 'PDV', metadata: { total: 10 }, occurred_at: '2026-05-01T12:00:00.000Z' },
    { id: 2, user_id: 'seller-user-id', user_email: 'vera@loja.com', app_role: 'seller', category: 'estoque', action: 'Aparelho editado', screen: null, metadata: null, occurred_at: '2026-05-01T11:00:00.000Z' },
  ];

  it('abre o histórico do usuário com a consulta certa e filtra por categoria', async () => {
    const user = userEvent.setup();
    tableResults.app_user_activity_logs = { data: LOGS, error: null };
    renderSettings();
    await openTab(user, 'Auditoria');

    await user.click(await screen.findByRole('button', { name: /vera@loja.com/ }));
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('Histórico cronológico - Vera Vendedora')).toBeInTheDocument();
    expect(await within(dialog).findByText('Venda criada')).toBeInTheDocument();
    expect(within(dialog).getByText('Tela: PDV')).toBeInTheDocument();
    expect(within(dialog).getByText('Aparelho editado')).toBeInTheDocument();
    expect(queryCalls.filter(([table]) => table === 'app_user_activity_logs')).toEqual([
      ['app_user_activity_logs', 'select', 'id, user_id, user_email, app_role, category, action, screen, metadata, occurred_at'],
      ['app_user_activity_logs', 'eq', 'user_id', 'seller-user-id'],
      ['app_user_activity_logs', 'order', 'occurred_at', { ascending: false }],
      ['app_user_activity_logs', 'limit', 300],
    ]);

    await user.selectOptions(within(dialog).getByRole('combobox'), 'estoque');
    await waitFor(() => expect(within(dialog).queryByText('Venda criada')).not.toBeInTheDocument());
    expect(within(dialog).getByText('Aparelho editado')).toBeInTheDocument();

    await user.selectOptions(within(dialog).getByRole('combobox'), 'cancelamentos');
    expect(await within(dialog).findByText('Nenhum evento encontrado para este filtro.')).toBeInTheDocument();
  });

  it('erro ao carregar o histórico mostra a mensagem do Supabase', async () => {
    const user = userEvent.setup();
    tableResults.app_user_activity_logs = { data: null, error: { message: 'falhou log' } };
    renderSettings();
    await openTab(user, 'Auditoria');

    await user.click(await screen.findByRole('button', { name: /vera@loja.com/ }));
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('falhou log'));
  });

  it('sem usuários mostra o estado vazio', async () => {
    const user = userEvent.setup();
    tableResults.user_access_roles = { data: [], error: null };
    renderSettings();
    await openTab(user, 'Auditoria');
    expect(await screen.findByText('Sem usuarios para auditar.')).toBeInTheDocument();
  });
});

describe('Settings — permissões por função', () => {
  const checkboxFor = (roleLabel: string, rowIndex: number, column: number) => {
    const roleCard = screen
      .getAllByText(roleLabel, { selector: 'p' })
      .map((node) => node.closest('div.overflow-hidden'))
      .find(Boolean) as HTMLElement;
    const row = within(roleCard).getAllByRole('row')[rowIndex + 1];
    return within(row).getAllByRole('checkbox')[column];
  };

  it('desmarcar visível zera editar e excluir', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Permissões por função');

    await user.click(checkboxFor('Gerente', 0, 0));
    await waitFor(() =>
      expect(updatePermissionMock).toHaveBeenCalledWith('manager', PERMISSION_DEFINITIONS[0].key, {
        visible: false, editable: false, deletable: false,
      })
    );
  });

  it('desmarcar editável com excluir ligado desliga os dois; nos demais casos muda só a ação', async () => {
    const user = userEvent.setup();
    const key = PERMISSION_DEFINITIONS[0].key;
    setPermissions(() => true, buildMatrix({ seller: { [key]: { visible: true, editable: true, deletable: true } } }));
    renderSettings();
    await openTab(user, 'Permissões por função');

    await user.click(checkboxFor('Vendedor', 0, 1));
    await waitFor(() => expect(updatePermissionMock).toHaveBeenCalledWith('seller', key, { editable: false, deletable: false }));

    await user.click(checkboxFor('Gerente', 0, 2));
    await waitFor(() => expect(updatePermissionMock).toHaveBeenCalledWith('manager', key, { deletable: true }));
  });

  it('linha do admin fica travada, e tudo trava sem permissão de editar', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Permissões por função');
    expect(checkboxFor('Admin', 0, 0)).toBeDisabled();
    expect(checkboxFor('Gerente', 0, 0)).toBeEnabled();
  });

  it('sem permissão de editar, todos os checkboxes ficam desabilitados', async () => {
    const user = userEvent.setup();
    setPermissions((key, action) => !(key === 'permissions_privacy' && action === 'editable'));
    renderSettings();
    await openTab(user, 'Permissões por função');
    expect(checkboxFor('Gerente', 0, 0)).toBeDisabled();
  });

  it('erro ao atualizar permissão mostra o erro', async () => {
    const user = userEvent.setup();
    updatePermissionMock.mockRejectedValueOnce(new Error('falha perm'));
    renderSettings();
    await openTab(user, 'Permissões por função');
    await user.click(checkboxFor('Gerente', 0, 0));
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('falha perm'));
  });
});

describe('Settings — financeiro', () => {
  it('categoria padrão não tem botão de remover e mostra o selo', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Financeiro');

    expect(screen.queryByRole('button', { name: 'Remover categoria Fornecedores' })).not.toBeInTheDocument();
    expect(screen.getByText('Padrão')).toBeInTheDocument();
  });

  it('valida o nome e adiciona categoria de entrada', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Financeiro');
    await user.click(screen.getByRole('button', { name: 'Nova Categoria' }));

    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(toastErrorMock).toHaveBeenCalledWith('Informe um nome para a categoria.');

    await user.type(screen.getByPlaceholderText('Ex: Aluguel, Bonus, etc.'), ' Aluguel ');
    await user.click(screen.getByRole('button', { name: 'Entrada (+)' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Categoria adicionada.'));
    expect(addFinancialCategoryMock).toHaveBeenCalledWith({ name: 'Aluguel', type: 'IN', isDefault: false });
  });

  it('edita categoria trocando o tipo', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Financeiro');
    await user.click(screen.getByRole('button', { name: 'Editar categoria Servico Tecnico' }));

    await user.click(screen.getByRole('button', { name: 'Saída (-)' }));
    await user.click(screen.getByRole('button', { name: 'Salvar Alterações' }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Categoria atualizada.'));
    expect(updateFinancialCategoryMock).toHaveBeenCalledWith('fcat-in-1', { name: 'Servico Tecnico', type: 'OUT' });
  });

  it('erro ao salvar categoria mostra a mensagem do erro', async () => {
    const user = userEvent.setup();
    addFinancialCategoryMock.mockRejectedValueOnce(new Error('duplicada'));
    renderSettings();
    await openTab(user, 'Financeiro');
    await user.click(screen.getByRole('button', { name: 'Nova Categoria' }));
    await user.type(screen.getByPlaceholderText('Ex: Aluguel, Bonus, etc.'), 'Aluguel');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('duplicada'));
  });

  it('cancelar fecha o modal', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Financeiro');
    await user.click(screen.getByRole('button', { name: 'Nova Categoria' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Nova Categoria Financeira' })).not.toBeInTheDocument());
  });
});

describe('Settings — privacidade e dados', () => {
  it('sem suporte a Notification mostra push "Não suportado"; com permissão concedida mostra "Ativado"', async () => {
    const user = userEvent.setup();
    const first = renderSettings();
    await openTab(user, 'Privacidade e dados');
    expect(screen.getByText('Não suportado')).toBeInTheDocument();
    first.unmount();

    vi.stubGlobal('Notification', { permission: 'granted' });
    renderSettings();
    await openTab(user, 'Privacidade e dados');
    expect(screen.getByText('Ativado')).toBeInTheDocument();
  });

  it('exportar dados sem sessão avisa que a sessão expirou', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    getSessionMock.mockResolvedValueOnce({ data: { session: null } });
    renderSettings();
    await openTab(user, 'Privacidade e dados');

    await user.click(screen.getByRole('button', { name: /Exportar meus dados/ }));
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('Sessão expirada. Faça login novamente.'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('exportar dados chama a edge function com o token e baixa o arquivo', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['{}']) }));
    vi.stubGlobal('fetch', fetchMock);
    const createObjectURL = vi.fn(() => 'blob:x');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderSettings();
    await openTab(user, 'Privacidade e dados');

    await user.click(screen.getByRole('button', { name: /Exportar meus dados/ }));
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Dados exportados com sucesso.', { title: 'Exportação concluída' }));
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:54321/functions/v1/user-data-export', {
      headers: { Authorization: 'Bearer tok-123' },
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });

  it('exportar dados com resposta de erro avisa para tentar de novo', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
    renderSettings();
    await openTab(user, 'Privacidade e dados');

    await user.click(screen.getByRole('button', { name: /Exportar meus dados/ }));
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('Não foi possível exportar os dados. Tente novamente.'));
  });

  it('solicita a exclusão, sai da conta e permite cancelar', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_url: string, init?: { method?: string }) => ({
      json: async () => (init?.method === 'POST'
        ? { ok: true, scheduled_delete_at: '2026-06-01T12:00:00.000Z', message: 'Agendada.' }
        : { ok: true }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    renderSettings();
    await openTab(user, 'Privacidade e dados');

    await user.click(screen.getByRole('button', { name: /Excluir minha conta/ }));
    await waitFor(() => expect(signOutMock).toHaveBeenCalledTimes(1));
    expect(toastConfirmMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'Solicitar exclusão da conta', variant: 'danger' }));
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:54321/functions/v1/user-account-delete', {
      method: 'POST',
      headers: { Authorization: 'Bearer tok-123', 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Solicitado pelo usuário via Configurações' }),
    });
    expect(toastInfoMock).toHaveBeenCalledWith('Agendada.', { title: 'Exclusão solicitada', durationMs: 8000 });
    expect(screen.getByText('Exclusão de conta agendada')).toBeInTheDocument();
    expect(screen.getByText(/Será excluída em:/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar exclusão' }));
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Exclusão de conta cancelada.', { title: 'Cancelado' }));
    expect(fetchMock).toHaveBeenLastCalledWith('http://localhost:54321/functions/v1/user-account-delete', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer tok-123' },
    });
    expect(screen.getByRole('button', { name: /Excluir minha conta/ })).toBeInTheDocument();
  });

  it('não solicita a exclusão se o usuário não confirmar; resposta sem ok mostra erro', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => ({ json: async () => ({ ok: false }) }));
    vi.stubGlobal('fetch', fetchMock);
    renderSettings();
    await openTab(user, 'Privacidade e dados');

    toastConfirmMock.mockResolvedValueOnce(false);
    await user.click(screen.getByRole('button', { name: /Excluir minha conta/ }));
    await waitFor(() => expect(toastConfirmMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Excluir minha conta/ }));
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('Não foi possível solicitar a exclusão. Tente novamente.'));
    expect(signOutMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Excluir minha conta/ })).toBeEnabled();
  });
});

describe('Settings — notificações e sobre', () => {
  it('no iPhone fora do modo instalado mostra o aviso de instalar na Tela de Início', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)');
    vi.stubGlobal('matchMedia', () => fakeMediaQueryList(false));
    renderSettings();
    await openTab(user, 'Dispositivo e notificações');

    expect(screen.getByText('push-opt-in')).toBeInTheDocument();
    expect(screen.getByText(/No iPhone, as notificações push só funcionam/)).toBeInTheDocument();
  });

  it('fora do iPhone não mostra o aviso', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openTab(user, 'Dispositivo e notificações');
    expect(screen.queryByText(/No iPhone, as notificações push só funcionam/)).not.toBeInTheDocument();
  });

  it('sem atualização pendente avisa que já está na versão mais recente', async () => {
    const user = userEvent.setup();
    const registration = { waiting: null, update: vi.fn(async () => undefined) };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve(registration) } });
    renderSettings();
    await openTab(user, 'Sobre');

    await user.click(screen.getByRole('button', { name: /Verificar atualizações/ }));
    await waitFor(() =>
      expect(toastInfoMock).toHaveBeenCalledWith('O app já está na versão mais recente.', { title: 'Sem atualizações' })
    );
  });

  it('sem service worker avisa que não conseguiu verificar', async () => {
    const user = userEvent.setup();
    const descriptor = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
    // O jsdom não tem serviceWorker; um teste anterior pode ter definido.
    Reflect.deleteProperty(navigator, 'serviceWorker');
    renderSettings();
    await openTab(user, 'Sobre');

    await user.click(screen.getByRole('button', { name: /Verificar atualizações/ }));
    expect(toastInfoMock).toHaveBeenCalledWith('Não foi possível verificar atualizações.');
    if (descriptor) Object.defineProperty(navigator, 'serviceWorker', descriptor);
  });
});
