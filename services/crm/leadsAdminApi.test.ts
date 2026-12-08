import { describe, expect, it, vi } from 'vitest';
import { buildLeadSearchFilters, extractLeadItems } from './leadsAdminApi';

vi.mock('../supabase', () => ({ supabase: {} }));

describe('buildLeadSearchFilters', () => {
  it('sem critério não manda filtro', () => {
    expect(buildLeadSearchFilters({ search: '  ', funnelStage: '', customerFilter: 'all' })).toEqual({});
  });

  it('apara busca e etapa e traduz o tipo', () => {
    expect(buildLeadSearchFilters({ search: ' ana ', funnelStage: ' novo ', customerFilter: 'customer' }))
      .toEqual({ search: 'ana', funnel_stage: 'novo', is_customer: true });
    expect(buildLeadSearchFilters({ search: '', funnelStage: '', customerFilter: 'lead' }))
      .toEqual({ is_customer: false });
  });
});

describe('extractLeadItems', () => {
  it('aceita { items } ou a lista direto', () => {
    expect(extractLeadItems({ items: [1, 2] })).toEqual([1, 2]);
    expect(extractLeadItems([3])).toEqual([3]);
  });

  it('qualquer outra resposta vira lista vazia', () => {
    expect(extractLeadItems(null)).toEqual([]);
    expect(extractLeadItems({ items: 'x' })).toEqual([]);
    expect(extractLeadItems({})).toEqual([]);
  });
});
