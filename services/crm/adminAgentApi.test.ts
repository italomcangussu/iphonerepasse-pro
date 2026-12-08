import { describe, expect, it, vi } from 'vitest';
import { pickAdminSellers } from './adminAgentApi';

vi.mock('../supabase', () => ({ supabase: {} }));

describe('pickAdminSellers', () => {
  it('fica só com vendedores cujo usuário tem perfil admin, no formato da tela', () => {
    const result = pickAdminSellers(
      [{ id: 'u1' }, { id: 'u-sem-vendedor' }],
      [
        { name: 'Ítalo', email: 'italo@example.com', auth_user_id: 'u1' },
        { name: 'Vendedor', email: 'v@example.com', auth_user_id: 'u2' },
      ],
    );

    expect(result).toEqual([{ authUserId: 'u1', name: 'Ítalo', email: 'italo@example.com' }]);
  });

  it('sem perfis admin não há opções', () => {
    expect(pickAdminSellers([], [{ name: 'A', email: 'a@x', auth_user_id: 'u1' }])).toEqual([]);
  });
});
