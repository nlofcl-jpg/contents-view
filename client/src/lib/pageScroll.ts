export function getPageScrollTarget(container: HTMLElement | null): HTMLElement | Window {
  if (container && /^(auto|scroll|hidden)$/.test(getComputedStyle(container).overflowY)) {
    return container;
  }
  return window;
}
