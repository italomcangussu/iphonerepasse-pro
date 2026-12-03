// iOS 26: às vezes o teclado fecha e `visualViewport.offsetTop` não volta a 0.
// O viewport de layout fica deslocado para cima, o cabeçalho some e a barra
// inferior é pintada no meio da tela. Aqui detectamos a sobra, pedimos ao
// WebKit que reancore e, se ele não o fizer, compensamos por CSS
// (`.viewport-anchored` em index.css).

const STALE_THRESHOLD = 40;
// O iOS assenta a geometria ~300 ms depois de o teclado sair.
const SETTLE_DELAY_MS = 400;
const NUDGE_CHECK_DELAY_MS = 120;
const OFFSET_VAR = '--viewport-stale-offset';
const STALE_CLASS = 'has-stale-viewport';

type ViewportReading = {
  offsetTop: number;
  height: number;
  scale: number;
  innerHeight: number;
  hasEditableFocus: boolean;
};

export const resolveStaleOffset = (reading: ViewportReading): number => {
  if (reading.scale > 1.01) return 0; // pinça de zoom desloca de verdade
  const keyboardOccludes = reading.innerHeight - reading.height > STALE_THRESHOLD;
  if (reading.hasEditableFocus && keyboardOccludes) return 0; // teclado aberto
  return reading.offsetTop > STALE_THRESHOLD ? Math.round(reading.offsetTop) : 0;
};

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);

const isEditable = (element: Element | null): boolean => {
  if (element instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(element.type);
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true;
  return element instanceof HTMLElement && element.isContentEditable === true;
};

const nudgeScroll = () => {
  const { scrollX, scrollY } = window;
  window.scrollTo(scrollX, scrollY > 0 ? scrollY - 1 : 1);
  window.requestAnimationFrame(() => window.scrollTo(scrollX, scrollY));
};

export const watchStaleViewportOffset = (): (() => void) => {
  const viewport = window.visualViewport;
  if (!viewport) return () => undefined;

  const root = document.documentElement;
  let timer = 0;
  let nudged = false;

  const readStaleOffset = () =>
    resolveStaleOffset({
      offsetTop: viewport.offsetTop,
      height: viewport.height,
      scale: viewport.scale,
      innerHeight: window.innerHeight,
      hasEditableFocus: isEditable(document.activeElement),
    });

  const apply = (offset: number) => {
    root.classList.toggle(STALE_CLASS, offset > 0);
    if (offset > 0) root.style.setProperty(OFFSET_VAR, `${offset}px`);
    else root.style.removeProperty(OFFSET_VAR);
  };

  const settle = () => {
    const offset = readStaleOffset();
    if (offset > 0 && !nudged) {
      nudged = true;
      nudgeScroll();
      timer = window.setTimeout(settle, NUDGE_CHECK_DELAY_MS);
      return;
    }
    if (offset === 0) nudged = false;
    apply(offset);
  };

  const schedule = () => {
    // Retirar a compensação é imediato; aplicar espera a animação do teclado.
    if (readStaleOffset() === 0) apply(0);
    window.clearTimeout(timer);
    timer = window.setTimeout(settle, SETTLE_DELAY_MS);
  };

  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', schedule);
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pageshow', schedule);
  window.addEventListener('orientationchange', schedule);
  // Campo removido do DOM com foco não dispara focusout no WebKit, e o offset
  // preso não emite evento do visualViewport: a rolagem seguinte o revela.
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('touchend', schedule, { passive: true });

  return () => {
    window.clearTimeout(timer);
    viewport.removeEventListener('resize', schedule);
    viewport.removeEventListener('scroll', schedule);
    document.removeEventListener('focusin', schedule);
    document.removeEventListener('focusout', schedule);
    document.removeEventListener('visibilitychange', schedule);
    window.removeEventListener('pageshow', schedule);
    window.removeEventListener('orientationchange', schedule);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('touchend', schedule);
    apply(0);
  };
};
