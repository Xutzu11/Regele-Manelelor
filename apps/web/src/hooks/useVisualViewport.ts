import { useEffect } from 'react';

const VVH_LOCK_CLASS = 'vvh-locked';
let lockCount = 0;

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
    let burstTimers: Array<ReturnType<typeof setTimeout>> = [];
    let rafId: number | null = null;

    const clearBurst = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      for (const t of burstTimers) clearTimeout(t);
      burstTimers = [];
    };

    const syncNow = () => {
      const currOrientation = window.innerWidth > window.innerHeight ? 'L' : 'P';
      if (currOrientation !== lastOrientation) {
        lastOrientation = currOrientation;
        maxHeight = window.innerHeight;
      } else if (window.innerHeight > maxHeight) {
        maxHeight = window.innerHeight;
      }

      const vh = vv ? Math.round(vv.height) : window.innerHeight;
      const locked = root.classList.contains(VVH_LOCK_CLASS);
      const baseline = Math.max(window.innerHeight, maxHeight);
      const kbOpen = baseline - vh > 120 && vh < baseline * 0.82;

      if (locked && window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }

      const vvTop = locked && vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      root.style.setProperty('--vvh', `${vh}px`);
      root.style.setProperty('--vv-top', `${vvTop}px`);
      root.classList.toggle('kb-open', kbOpen);
    };

    const scheduleSyncBurst = () => {
      clearBurst();
      syncNow();
      rafId = requestAnimationFrame(syncNow);
      burstTimers = [80, 220, 420].map((delay) => setTimeout(syncNow, delay));
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!root.classList.contains(VVH_LOCK_CLASS) || !root.classList.contains('kb-open')) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-allow-scroll="true"]')) return;
      e.preventDefault();
    };

    syncNow();
    vv?.addEventListener('resize', syncNow);
    vv?.addEventListener('scroll', syncNow);
    window.addEventListener('resize', syncNow);
    window.addEventListener('orientationchange', scheduleSyncBurst);
    window.addEventListener('focusin', scheduleSyncBurst);
    window.addEventListener('focusout', scheduleSyncBurst);
    window.addEventListener('vvh:sync', syncNow);
    document.addEventListener('touchmove', onTouchMove, { passive: false });

    return () => {
      clearBurst();
      vv?.removeEventListener('resize', syncNow);
      vv?.removeEventListener('scroll', syncNow);
      window.removeEventListener('resize', syncNow);
      window.removeEventListener('orientationchange', scheduleSyncBurst);
      window.removeEventListener('focusin', scheduleSyncBurst);
      window.removeEventListener('focusout', scheduleSyncBurst);
      window.removeEventListener('vvh:sync', syncNow);
      document.removeEventListener('touchmove', onTouchMove);
      root.classList.remove('kb-open');
      root.style.setProperty('--vv-top', '0px');
    };
  }, []);
}

/**
 * Pins the outer app shell to visualViewport (top: --vv-top, height: --vvh) during
 * active guessing screens so iOS Safari never pans past the game container.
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
