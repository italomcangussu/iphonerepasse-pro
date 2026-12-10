import { describe, expect, it } from 'vitest';
import { DeviceType, type DeviceCatalogItem } from '../../types';
import { colorNameTaken, colorRemovalKeepsModel, groupDeviceCatalog, modelNameTaken } from './deviceCatalogGroups';

const catalog: DeviceCatalogItem[] = [
  { id: 'c1', type: DeviceType.IPHONE, model: 'iPhone Loja', color: 'Verde' },
  { id: 'c2', type: DeviceType.IPHONE, model: 'iPhone Loja', color: 'Azul' },
  { id: 'c3', type: DeviceType.ACCESSORY, model: 'StarLink Mini', color: '' },
  { id: 'c4', type: DeviceType.IPHONE, model: 'iPhone 10 Teste', color: 'Preto' }
];

describe('deviceCatalogGroups', () => {
  it('junta as linhas em modelos com as cores em ordem alfabética', () => {
    const groups = groupDeviceCatalog(catalog);
    const loja = groups.find((group) => group.model === 'iPhone Loja');

    expect(groups.map((group) => group.model)).toEqual(['StarLink Mini', 'iPhone 10 Teste', 'iPhone Loja']);
    expect(loja?.entryIds).toEqual(['c1', 'c2']);
    expect(loja?.colors.map((color) => color.color)).toEqual(['Azul', 'Verde']);
  });

  it('modelo sem cor aparece sem cores', () => {
    const starlink = groupDeviceCatalog(catalog).find((group) => group.model === 'StarLink Mini');
    expect(starlink?.colors).toEqual([]);
  });

  it('acusa nome de modelo repetido no mesmo tipo, sem contar o próprio modelo', () => {
    const loja = groupDeviceCatalog(catalog).find((group) => group.model === 'iPhone Loja')!;
    expect(modelNameTaken(catalog, loja, ' iphone 10 teste ')).toBe(true);
    expect(modelNameTaken(catalog, loja, 'IPHONE LOJA')).toBe(false);
    expect(modelNameTaken(catalog, loja, 'StarLink Mini')).toBe(false);
  });

  it('acusa cor repetida no mesmo modelo', () => {
    const loja = groupDeviceCatalog(catalog).find((group) => group.model === 'iPhone Loja')!;
    expect(colorNameTaken(loja, 'c1', 'azul')).toBe(true);
    expect(colorNameTaken(loja, 'c1', 'Verde escuro')).toBe(false);
  });

  it('excluir a única cor de um modelo mantém o modelo', () => {
    const groups = groupDeviceCatalog(catalog);
    expect(colorRemovalKeepsModel(groups.find((group) => group.model === 'iPhone 10 Teste')!)).toBe('clear-color');
    expect(colorRemovalKeepsModel(groups.find((group) => group.model === 'iPhone Loja')!)).toBe('delete-row');
  });
});
