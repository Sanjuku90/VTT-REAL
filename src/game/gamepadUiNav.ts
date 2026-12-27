export type PadNavDirection = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[role="tab"]:not([aria-disabled="true"])',
  '[role="button"]:not([aria-disabled="true"])',
].join(',');

function getActiveContainer(): HTMLElement {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
  if (dialogs.length > 0) {
    return dialogs[dialogs.length - 1];
  }
  return document.body;
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.05;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => el.tabIndex >= 0 && isElementVisible(el));
}

function markPadNavActive(): void {
  if (document.body.dataset.padNav !== 'true') {
    document.body.dataset.padNav = 'true';
  }
}

export function clearPadNavMode(): void {
  if (document.body.dataset.padNav) {
    delete document.body.dataset.padNav;
  }
}

function focusControl(el: HTMLElement): void {
  markPadNavActive();
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function ensureInitialFocus(): void {
  const container = getActiveContainer();
  const active = document.activeElement as HTMLElement | null;
  if (active && active !== document.body && container.contains(active) && isElementVisible(active)) {
    return;
  }
  const items = getFocusableElements(container);
  if (items.length === 0) return;
  const preferred =
    items.find((el) => el.dataset.padDefault === 'true') ??
    items.find((el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label')?.startsWith('Fermer') !== true) ??
    items[0];
  focusControl(preferred);
}

/** Step focused range slider via native setter so React controlled inputs update cleanly. */
export function adjustFocusedRange(dir: 'left' | 'right'): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement) || active.type !== 'range') {
    return false;
  }
  const min = active.min !== '' ? Number(active.min) : 0;
  const max = active.max !== '' ? Number(active.max) : 100;
  const step = active.step && active.step !== 'any' ? Number(active.step) : (max - min) / 20;
  const cur = Number(active.value);
  const delta = dir === 'right' ? step : -step;
  const next = Math.max(min, Math.min(max, Number((cur + delta).toFixed(4))));
  if (next === cur) return true;

  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) {
    setter.call(active, String(next));
  } else {
    active.value = String(next);
  }
  active.dispatchEvent(new Event('input', { bubbles: true }));
  active.dispatchEvent(new Event('change', { bubbles: true }));
  markPadNavActive();
  return true;
}

/** Move gamepad focus spatially inside the active modal or overlay screen. */
export function navigateFocus(dir: PadNavDirection): boolean {
  const container = getActiveContainer();
  const items = getFocusableElements(container);
  if (items.length === 0) return false;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !container.contains(active) || !items.includes(active)) {
    const preferred =
      items.find((el) => el.dataset.padDefault === 'true') ??
      items.find((el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label')?.startsWith('Fermer') !== true) ??
      items[0];
    focusControl(preferred);
    return true;
  }

  const curRect = active.getBoundingClientRect();
  const cx = curRect.left + curRect.width * 0.5;
  const cy = curRect.top + curRect.height * 0.5;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < items.length; i++) {
    const el = items[i];
    if (el === active) continue;
    const r = el.getBoundingClientRect();
    const tx = r.left + r.width * 0.5;
    const ty = r.top + r.height * 0.5;
    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let cross = 0;
    if (dir === 'right') {
      if (dx <= 4) continue;
      primary = dx;
      cross = Math.abs(dy);
    } else if (dir === 'left') {
      if (dx >= -4) continue;
      primary = -dx;
      cross = Math.abs(dy);
    } else if (dir === 'down') {
      if (dy <= 4) continue;
      primary = dy;
      cross = Math.abs(dx);
    } else {
      if (dy >= -4) continue;
      primary = -dy;
      cross = Math.abs(dx);
    }

    // Weight perpendicular drift higher so grid rows/columns snap naturally
    const score = primary + cross * 2.1;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    focusControl(best);
    return true;
  }

  // Fallback linear wrap for top/bottom navigation so D-pad never feels stuck
  const idx = items.indexOf(active);
  if (dir === 'down' || dir === 'right') {
    focusControl(items[(idx + 1) % items.length]);
    return true;
  }
  focusControl(items[(idx - 1 + items.length) % items.length]);
  return true;
}

/** Activate the currently focused control when pressing A / Cross on a controller. */
export function activateFocusedControl(): boolean {
  const container = getActiveContainer();
  const active = document.activeElement as HTMLElement | null;
  if (!active || active === document.body || !container.contains(active) || !isElementVisible(active)) {
    return false;
  }
  if (active instanceof HTMLInputElement && active.type === 'range') {
    return true;
  }
  active.click();
  return true;
}
