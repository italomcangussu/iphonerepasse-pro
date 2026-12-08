import { describe, expect, it } from 'vitest';
import {
  EMPTY_CREATE_USER_FORM,
  accountDraftFromUser,
  applySellerToNewUser,
  buildAccountUpdate,
  buildPermissionPatch,
  editFormFromUser,
  filterLogsByCategory,
  logCategoryBadgeClass,
  parsePreviousVisitedItem,
  pushPermissionLabel,
  sellersWithoutAccess,
  toProvisionPayload,
  toUpdateUserPayload,
  validateNewUser,
  validatePasswordChange,
  validateUserEdit,
} from './settingsRules';
import { visibleSettingsSections } from './settingsSections';
import type { ActivityLogRow } from '../../services/settingsApi';
import type { Seller } from '../../types';

const SELLERS: Seller[] = [
  { id: 's1', name: 'Vera', email: 'vera@x.com', authUserId: 'u1', storeId: 'store-a', totalSales: 0 },
  { id: 's2', name: 'Paulo', email: 'paulo@x.com', authUserId: '', storeId: 'store-b', totalSales: 0 },
];

describe('buildPermissionPatch', () => {
  const on = { visible: true, editable: true, deletable: true };

  it('esconder o módulo desliga as três ações', () => {
    expect(buildPermissionPatch(on, 'visible', false)).toEqual({ visible: false, editable: false, deletable: false });
  });

  it('tirar editar com excluir ligado tira os dois', () => {
    expect(buildPermissionPatch(on, 'editable', false)).toEqual({ editable: false, deletable: false });
  });

  it('nos demais casos muda só a ação marcada', () => {
    expect(buildPermissionPatch({ ...on, deletable: false }, 'editable', false)).toEqual({ editable: false });
    expect(buildPermissionPatch(on, 'deletable', false)).toEqual({ deletable: false });
    expect(buildPermissionPatch(on, 'visible', true)).toEqual({ visible: true });
  });
});

describe('visibleSettingsSections', () => {
  it('mantém as seções sem permissão exigida e filtra as demais pela permissão visível', () => {
    const ids = visibleSettingsSections((key) => key === 'user_logs').map((section) => section.id);
    expect(ids).toEqual(['menu', 'notifications', 'privacy', 'logs', 'about']);
  });
});

describe('pushPermissionLabel', () => {
  it('traduz cada estado', () => {
    expect(pushPermissionLabel('granted')).toBe('Ativado');
    expect(pushPermissionLabel('denied')).toBe('Bloqueado');
    expect(pushPermissionLabel('default')).toBe('Não decidido');
    expect(pushPermissionLabel('unsupported')).toBe('Não suportado');
  });
});

describe('parsePreviousVisitedItem', () => {
  it('devolve o item válido', () => {
    expect(parsePreviousVisitedItem('{"path":"/pdv","label":"PDV","x":1}')).toEqual({ path: '/pdv', label: 'PDV' });
  });

  it('ignora vazio, JSON inválido, item incompleto e a própria tela', () => {
    expect(parsePreviousVisitedItem(null)).toBeNull();
    expect(parsePreviousVisitedItem('{quebrado')).toBeNull();
    expect(parsePreviousVisitedItem('{"path":"/pdv"}')).toBeNull();
    expect(parsePreviousVisitedItem('null')).toBeNull();
    expect(parsePreviousVisitedItem('{"path":"/settings","label":"Config"}')).toBeNull();
  });
});

describe('auditoria', () => {
  const log = (id: number, category: string): ActivityLogRow => ({
    id, user_id: 'u', user_email: null, app_role: 'seller', category, action: 'a', screen: null, metadata: null, occurred_at: '2026-01-01',
  });

  it('filtra por categoria e "all" devolve tudo', () => {
    const logs = [log(1, 'vendas'), log(2, 'estoque')];
    expect(filterLogsByCategory(logs, 'all')).toBe(logs);
    expect(filterLogsByCategory(logs, 'estoque').map((entry) => entry.id)).toEqual([2]);
  });

  it('cor do selo por categoria, cinza para desconhecida', () => {
    expect(logCategoryBadgeClass('vendas')).toBe('bg-emerald-100 text-emerald-700');
    expect(logCategoryBadgeClass('outros')).toBe('bg-gray-100 text-gray-700');
    expect(logCategoryBadgeClass('toString')).toBe('bg-gray-100 text-gray-700');
  });
});

describe('conta própria', () => {
  it('rascunho vem do full_name, cai para name, e formata o telefone', () => {
    expect(accountDraftFromUser({ email: 'a@x.com', user_metadata: { name: 'Ana', phone: '85988887777' } })).toEqual({
      fullName: 'Ana', phone: '(85) 98888-7777', email: 'a@x.com',
    });
    expect(accountDraftFromUser(null)).toEqual({ fullName: '', phone: '', email: '' });
  });

  it('update mantém metadados, apara campos e só manda email quando mudou', () => {
    const user = { email: 'a@x.com', user_metadata: { avatar: 'p', name: 'Velho' } };
    expect(buildAccountUpdate(user, { fullName: ' Ana ', phone: ' 1 ', email: ' a@x.com ' })).toEqual({
      payload: { data: { avatar: 'p', name: 'Ana', full_name: 'Ana', phone: '1' } },
      emailChanged: false,
    });
    expect(buildAccountUpdate(user, { fullName: 'Ana', phone: '', email: 'b@x.com' })).toMatchObject({
      payload: { email: 'b@x.com' },
      emailChanged: true,
    });
  });

  it('valida a troca de senha na ordem: vazio, tamanho, confirmação', () => {
    expect(validatePasswordChange('', 'x')).toBe('Preencha a nova senha e a confirmacao.');
    expect(validatePasswordChange('12345', '12345')).toBe('A senha deve ter no minimo 6 caracteres.');
    expect(validatePasswordChange('123456', '123457')).toBe('A confirmacao de senha nao confere.');
    expect(validatePasswordChange('123456', '123456')).toBeNull();
  });
});

describe('usuários do app', () => {
  const draft = { ...EMPTY_CREATE_USER_FORM, name: ' Ana ', email: ' ana@x.com ', password: '123456', storeId: 'store-a', sellerId: 's2' };

  it('valida o novo usuário', () => {
    expect(validateNewUser({ ...draft, name: '  ' })).toBe('Informe o nome do usuario.');
    expect(validateNewUser({ ...draft, email: '' })).toBe('Informe o email de acesso.');
    expect(validateNewUser({ ...draft, password: '12345' })).toBe('A senha deve ter no minimo 6 caracteres.');
    expect(validateNewUser(draft)).toBeNull();
  });

  it('admin vai sem loja e sem vendedor; os demais levam o vínculo ou undefined', () => {
    expect(toProvisionPayload(draft)).toEqual({
      name: 'Ana', email: 'ana@x.com', password: '123456', role: 'seller', storeId: 'store-a', sellerId: 's2',
    });
    expect(toProvisionPayload({ ...draft, role: 'admin' })).toMatchObject({ storeId: undefined, sellerId: undefined });
    expect(toProvisionPayload({ ...draft, storeId: '', sellerId: '' })).toMatchObject({ storeId: undefined, sellerId: undefined });
  });

  it('vendedor escolhido preenche nome e loja só se vazios', () => {
    expect(applySellerToNewUser(EMPTY_CREATE_USER_FORM, SELLERS, 's2')).toMatchObject({ sellerId: 's2', name: 'Paulo', storeId: 'store-b' });
    expect(applySellerToNewUser({ ...EMPTY_CREATE_USER_FORM, name: 'X', storeId: 'store-a' }, SELLERS, 's2'))
      .toMatchObject({ sellerId: 's2', name: 'X', storeId: 'store-a' });
    expect(applySellerToNewUser({ ...EMPTY_CREATE_USER_FORM, sellerId: 's2' }, SELLERS, '')).toEqual(EMPTY_CREATE_USER_FORM);
  });

  it('lista para vincular só vendedores sem acesso', () => {
    expect(sellersWithoutAccess(SELLERS).map((seller) => seller.id)).toEqual(['s2']);
  });

  it('edição: rascunho a partir do usuário, validação e payload', () => {
    const form = editFormFromUser({ user_id: 'u1', display_name: 'Vera', email: 'vera@x.com', app_role: 'seller' }, SELLERS);
    expect(form).toEqual({ userId: 'u1', name: 'Vera', email: 'vera@x.com', role: 'seller', storeId: 'store-a' });
    expect(editFormFromUser({ user_id: 'zz', display_name: 'Z', email: 'z@x.com', app_role: 'manager' }, SELLERS).storeId).toBe('');

    expect(validateUserEdit({ ...form, userId: ' ' })).toBe('Usuario invalido para edicao.');
    expect(validateUserEdit({ ...form, name: '' })).toBe('Informe o nome do usuario.');
    expect(validateUserEdit({ ...form, email: '' })).toBe('Informe o email de acesso.');
    expect(validateUserEdit(form)).toBeNull();

    expect(toUpdateUserPayload({ ...form, name: ' Vera V ' })).toEqual({
      userId: 'u1', name: 'Vera V', email: 'vera@x.com', role: 'seller', storeId: 'store-a',
    });
    expect(toUpdateUserPayload({ ...form, role: 'admin' }).storeId).toBeUndefined();
  });
});
