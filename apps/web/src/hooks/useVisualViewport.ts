import { useEffect } from 'react';

/**
 * Tracks visualViewport height (--vvh) and virtual keyboard state (.kb-open) on :root
 * so iOS Safari / iOS PWA compacts active game layouts cleanly when the keyboard opens.
 */
export function useVisualViewport() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    let maxHeight = window.innerHeight;
    let lastOrientation = window.innerWidth > window.innerHeight ? 'L' : 'P';

    const syncViewport = () => {
      const currOrientation = window.innerWidth > window.innerHeight ? 'L' : 'P';
      if (currOrientation !== lastOrientation) {
        lastOrientation = currOrientation;
        maxHeight = window.innerHeight;
      } else if (window.innerHeight > maxHeight) {
        maxHeight = window.innerHeight;
      }
      const vh = vv ? Math.round(vv.height) : window.innerHeight;
      root.style.setProperty('--vvh', `${vh}px`);
      const baseline = Math.max(window.innerHeight, maxHeight);
      const kbOpen = baseline - vh > 120 && vh < baseline * 0.82;
      root.classList.toggle('kb-open', kbOpen);
    };

    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      root.classList.remove('kb-open');
    };
  }, []);
}
