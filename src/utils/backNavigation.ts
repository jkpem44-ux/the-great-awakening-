import { useEffect, useRef } from 'react';

let closingViaPopstateDepth = 0;
let adoptedStepsCount = 0;

export function runInsidePopstateClose<T>(fn: () => T): T {
  closingViaPopstateDepth += 1;
  try {
    return fn();
  } finally {
    window.setTimeout(() => {
      closingViaPopstateDepth = Math.max(0, closingViaPopstateDepth - 1);
    }, 0);
  }
}

export function isClosingViaPopstate(): boolean {
  return closingViaPopstateDepth > 0;
}

/**
 * Call when closing an overlay while simultaneously pushing a new navigation step
 * in the same tick, so the overlay's history entry is reused instead of triggering
 * an async history.back() that races with pushState.
 */
export function adoptOverlayHistoryStep(): void {
  adoptedStepsCount += 1;
}

export function pushHistoryStepEvent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('ga-push-history-step'));
  } catch {
    // non-fatal
  }
}

export function consumeHistoryStepEvent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('ga-consume-history-step'));
  } catch {
    // non-fatal
  }
}

/**
 * Ensures any modal, sheet, or drawer inside a page pushes a browser history step
 * when opened on web/PWA so the phone's hardware/system Back button always closes
 * the topmost layer and returns to the previous screen instead of leaving the app.
 */
export function useOverlayHistoryStep(isOpen: boolean): void {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    pushedRef.current = true;
    pushHistoryStepEvent();

    return () => {
      if (!pushedRef.current) return;
      pushedRef.current = false;
      if (adoptedStepsCount > 0) {
        adoptedStepsCount -= 1;
        return;
      }
      if (!isClosingViaPopstate()) {
        consumeHistoryStepEvent();
      }
    };
  }, [isOpen]);
}
