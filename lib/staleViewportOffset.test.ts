import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveStaleOffset, watchStaleViewportOffset } from './staleViewportOffset';

const base = { offsetTop: 0, height: 894, scale: 1, innerHeight: 894, hasEditableFocus: false };

describe('resolveStaleOffset', () => {
  it('é zero com a tela em repouso, com teclado aberto ou com zoom', () => {
    expect(resolveStaleOffset(base)).toBe(0);
    expect(resolveStaleOffset({ ...base, offsetTop: 386, height: 508, hasEditableFocus: true })).toBe(0);
    expect(resolveStaleOffset({ ...base, offsetTop: 316, scale: 2 })).toBe(0);
  });

  it('devolve a sobra quando o teclado já fechou, com ou sem foco', () => {
    expect(resolveStaleOffset({ ...base, offsetTop: 316 })).toBe(316);
    expect(resolveStaleOffset({ ...base, offsetTop: 316, hasEditableFocus: true })).toBe(316);
    expect(resolveStaleOffset({ ...base, offsetTop: 316, height: 578 })).toBe(316);
  });
});

describe('watchStaleViewportOffset', () => {
  const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: 894, scale: 1 });
  const root = document.documentElement;
  const scrollTo = vi.fn();
  let stop: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    scrollTo.mockReset();
    vi.stubGlobal('visualViewport', viewport);
    vi.stubGlobal('innerHeight', 894);
    vi.stubGlobal('scrollTo', scrollTo);
    viewport.offsetTop = 0;
    stop = watchStaleViewportOffset();
  });

  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('não compensa quando o empurrão de rolagem reancora a página', () => {
    viewport.offsetTop = 316;
    scrollTo.mockImplementation(() => { viewport.offsetTop = 0; });
    window.dispatchEvent(new Event('touchend'));
    vi.advanceTimersByTime(1000);
    expect(scrollTo).toHaveBeenCalled();
    expect(root.classList.contains('has-stale-viewport')).toBe(false);
  });

  it('compensa a sobra persistente e solta quando o iOS se corrige', () => {
    viewport.offsetTop = 316;
    document.dispatchEvent(new Event('focusout'));
    vi.advanceTimersByTime(1000);
    expect(root.style.getPropertyValue('--viewport-stale-offset')).toBe('316px');

    viewport.offsetTop = 0;
    viewport.dispatchEvent(new Event('resize'));
    expect(root.classList.contains('has-stale-viewport')).toBe(false);
    expect(root.style.getPropertyValue('--viewport-stale-offset')).toBe('');
  });
});
