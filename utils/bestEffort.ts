/**
 * Handler de `.catch` para operações de melhor esforço: limpeza, checagem
 * oportunista ou efeito cosmético cuja falha não muda o resultado da
 * operação principal. Usar o nome deixa explícito que ignorar é a decisão,
 * não um esquecimento; diga o motivo num comentário na chamada.
 */
export const ignoreBestEffortFailure = (): void => undefined;
