export function scrollFocusedFieldIntoView(target: EventTarget | null): void {
  if (
    !window.matchMedia('(max-width: 899px)').matches ||
    !(target instanceof HTMLElement) ||
    !target.matches('input, select, textarea')
  ) {
    return
  }

  window.setTimeout(() => {
    if (target.isConnected) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, 350)
}
