import { useEffect } from 'react';

const VVH_LOCK_CLASS = 'vvh-locked';
let lockCount = 0;

function computeAndApplyViewport(
  getBaseline: () => number,
  setBaseline: (h: number) => void,
  getOrientation: () => string,
  setOrientation: (o: string) => void
) {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const currOrientation = window.innerWidth > window.innerHeight ? 'L' : 'P';
  if (currOrientation !== getOrientation()) {
    setOrientation(currOrientation);
    setBaseline(window.innerHeight);
  } else if (window.innerHeight > getBaseline()) {
    setBaseline(window.innerHeight);
  }

  const vh = vv ? Math.round(vv.height) : window.innerHeight;
  const locked = root.classList.contains(VVH_LOCK_CLASS);
  const baseline = Math.max(window.innerHeight, getBaseline());
  const kbOpen = baseline - vh > 120 && vh < baseline * 0.82;

  // On iOS Safari, focusing a bottom input pans visualViewport.offsetTop even when
  // overflow is hidden. Reset window scroll AND expose exact --vv-top so the locked
  // game stage stays pinned pixel-for-pixel inside the visible area above the keyboard.
  if (locked && window.scrollY !== 0) {
    window.scrollTo(0, 0);
  }

  const vvTop = locked && vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;

  root.style.setProperty('--vvh', `${vh}px`);
  root.style.setProperty('--vv-top', `${vvTop}px`);
  root.classList.toggle('kb-open', kbOpen);
}

/**
 * Tracks visualViewport height (--vvh), top pan offset (--vv-top), and virtual keyboard
 * state (.kb-open) on :root so iOS Safari / iOS PWA never shows an empty gap below
 * active playing screens when the keyboard + accessory bar opens.
 */
export function useVisualViewport() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    let maxHeight = window.innerHeight;
    let lastOrientation = window.innerWidth > window.innerHeight ? 'L' : 'P';
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    let rafId: number | null = null;

    const syncNow = () => {
      computeAndApplyViewport(
        () => maxHeight,
        (h) => {
          maxHeight = h;
        },
        () => lastOrientation,
        (o) => {
          lastOrientation = o;
        }
      );
    };

    const scheduleSyncBurst = () => {
      syncNow();
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncNow);
      for (const delay of [80, 220, 420]) {
        const t = setTimeout(syncNow, delay);
        timers.push(t);
      }
    };

    const onFocusOut = () => {
      scheduleSyncBurst();
      const t = setTimeout(() => {
        if (root.classList.contains(VVH_LOCK_CLASS) && window.scrollY !== 0) {
          window.scrollTo(0, 0);
        }
        syncNow();
      }, 320);
      timers.push(t);
    };

    syncNow();
    vv?.addEventListener('resize', syncNow);
    vv?.addEventListener('scroll', syncNow);
    window.addEventListener('resize', syncNow);
    window.addEventListener('orientationchange', scheduleSyncBurst);
    window.addEventListener('focusin', scheduleSyncBurst);
    window.addEventListener('focusout', onFocusOut);
    window.addEventListener('vvh:sync', syncNow);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      for (const t of timers) clearTimeout(t);
      vv?.removeEventListener('resize', syncNow);
      vv?.removeEventListener('scroll', syncNow);
      window.removeEventListener('resize', syncNow);
      window.removeEventListener('orientationchange', scheduleSyncBurst);
      window.removeEventListener('focusin', scheduleSyncBurst);
      window.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('vvh:sync', syncNow);
      root.classList.remove('kb-open');
      root.style.setProperty('--vv-top', '0px');
    };
  }, []);
}

/**
 * Locks the outer app viewport shell to the exact visual viewport rectangle
 * (top: var(--vv-top), height: var(--vvh)) during active guessing screens so iOS Safari
 * never pans past the game container into an empty 100dvh background gap.
 */
export function useLockVisualViewport(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const root = document.documentElement;
    lockCount += 1;
    if (lockCount === 1) {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      root.classList.add(VVH_LOCK_CLASS);
      window.dispatchEvent(new Event('vvh:sync'));
    }

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        root.classList.remove(VVH_LOCK_CLASS);
        root.style.setProperty('--vv-top', '0px');
        if (window.scrollY !== 0) window.scrollTo(0, 0);
        window.dispatchEvent(new Event('vvh:sync'));
      }
    };
  }, [active]);
}
