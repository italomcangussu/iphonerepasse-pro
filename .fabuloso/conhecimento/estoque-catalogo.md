# Catálogo de aparelhos

Leia antes de mexer em `components/stock-form/DeviceCatalogManagerModal.tsx`, `deviceCatalogGroups.ts`, `registryActions.ts` ou na tabela `device_catalog`.

- Modelos/cores de linha da Apple são fixos em `constants.ts` (`APPLE_MODELS`, `MODEL_COLORS`); só os cadastrados pela loja (`device_catalog`, uma linha por modelo+cor, tabela SEM tenant_id, global entre empresas) são editáveis.
- `DeviceCatalogManagerModal` abre por "Editar modelos e cores" no `StockFormModal` (só aparece se há catálogo); lógica pura em `deviceCatalogGroups.ts`.
- Ações em `registryActions.ts`: `renameDeviceCatalogModel(entryIds, nome)`, `updateDeviceCatalogColor(id, cor)`, `removeDeviceCatalogEntries(ids)`.
- Renomear/excluir NÃO altera aparelhos já cadastrados (`stock_items` guarda o texto). Excluir a única cor de um modelo limpa a cor e mantém o modelo.
- RLS do `device_catalog` devolve 0 linhas sem permissão (update = inventory editable, delete = inventory deletable); as ações transformam isso em erro explícito.
