import type { DeviceCatalogItem, DeviceType } from '../../types';

/** Uma cor cadastrada pela loja para um modelo; `id` é a linha do catálogo. */
export interface CatalogColor {
  id: string;
  color: string;
}

/** Um modelo cadastrado pela loja, com as linhas do catálogo que o formam. */
export interface CatalogModelGroup {
  type: DeviceType;
  model: string;
  entryIds: string[];
  colors: CatalogColor[];
}

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

/** Junta as linhas do catálogo (uma por modelo+cor) em modelos com suas cores, em ordem alfabética. */
export const groupDeviceCatalog = (catalog: DeviceCatalogItem[]): CatalogModelGroup[] => {
  const groups = new Map<string, CatalogModelGroup>();

  catalog.forEach((entry) => {
    const key = `${entry.type}::${entry.model}`;
    const group = groups.get(key) ?? { type: entry.type, model: entry.model, entryIds: [], colors: [] };
    group.entryIds.push(entry.id);
    if (entry.color) group.colors.push({ id: entry.id, color: entry.color });
    groups.set(key, group);
  });

  return [...groups.values()]
    .map((group) => ({ ...group, colors: [...group.colors].sort((a, b) => byText(a.color, b.color)) }))
    .sort((a, b) => byText(a.type, b.type) || byText(a.model, b.model));
};

export const modelNameTaken = (catalog: DeviceCatalogItem[], group: CatalogModelGroup, nextModel: string): boolean =>
  catalog.some(
    (entry) => entry.type === group.type && !group.entryIds.includes(entry.id) && sameText(entry.model, nextModel)
  );

export const colorNameTaken = (group: CatalogModelGroup, colorId: string, nextColor: string): boolean =>
  group.colors.some((color) => color.id !== colorId && sameText(color.color, nextColor));

/**
 * Excluir a única linha de um modelo apagaria o modelo junto: nesse caso a linha fica e só a cor sai.
 */
export const colorRemovalKeepsModel = (group: CatalogModelGroup): 'delete-row' | 'clear-color' =>
  group.entryIds.length > 1 ? 'delete-row' : 'clear-color';
