export function createConnectionTooltip(plot: HTMLElement) {
  const tooltip = plot.querySelector<HTMLElement>('[data-connection-tooltip]')!;
  const title = tooltip.querySelector<HTMLElement>('strong')!;
  const relationship = tooltip.querySelector<HTMLElement>('span')!;
  let hovered: HTMLButtonElement | undefined;
  let focused: HTMLButtonElement | undefined;
  let leaveTimer = 0;

  function update() {
    if (hovered?.inert) hovered = undefined;
    if (focused?.inert) focused = undefined;
    const button = hovered || focused;
    tooltip.hidden = !button;
    if (!button) return;

    const name = button.querySelector('.network-caption')!.textContent;
    const reason = document.getElementById(button.getAttribute('aria-describedby')!)!.textContent;
    if (title.textContent !== name) title.textContent = name;
    if (relationship.textContent !== reason) relationship.textContent = reason;

    const bounds = plot.getBoundingClientRect();
    const anchor = button.getBoundingClientRect();
    const gap = 8;
    const width = tooltip.offsetWidth;
    const height = tooltip.offsetHeight;
    const x = (anchor.left + anchor.right - width) / 2 - bounds.left;
    const above = anchor.top - height - gap;
    const below = anchor.bottom + gap;
    const viewTop = Math.max(gap, bounds.top + gap);
    const viewBottom = Math.min(document.documentElement.clientHeight - gap, bounds.bottom - gap);
    const y = above >= viewTop || below + height > viewBottom ? above : below;
    tooltip.style.left = Math.max(gap, Math.min(bounds.width - width - gap, x)) + 'px';
    tooltip.style.top = Math.max(gap, Math.min(bounds.height - height - gap, y - bounds.top)) + 'px';
  }

  function finishHover() {
    clearTimeout(leaveTimer);
    // Leave enough time to cross the gap between the node and its tooltip.
    leaveTimer = window.setTimeout(() => {
      hovered = undefined;
      update();
    }, 160);
  }

  function dismiss() {
    clearTimeout(leaveTimer);
    hovered = undefined;
    focused = undefined;
    update();
  }

  function watch(button: HTMLButtonElement) {
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      clearTimeout(leaveTimer);
      hovered = button;
      update();
    });
    button.addEventListener('pointerleave', event => {
      const next = event.relatedTarget;
      if (hovered === button && !(next instanceof Node && tooltip.contains(next))) finishHover();
    });
    button.addEventListener('focus', () => {
      if (!button.matches(':focus-visible')) return;
      clearTimeout(leaveTimer);
      hovered = undefined;
      focused = button;
      update();
    });
    button.addEventListener('blur', () => {
      if (focused === button) {
        focused = undefined;
        update();
      }
    });
  }

  tooltip.addEventListener('pointerenter', () => clearTimeout(leaveTimer));
  tooltip.addEventListener('pointerleave', finishHover);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !tooltip.hidden) dismiss();
  });
  window.addEventListener('scroll', () => { if (!tooltip.hidden) update(); }, { passive: true });

  return { watch, update, dismiss };
}
