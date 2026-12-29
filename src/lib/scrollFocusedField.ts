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
      const rect = target.getBoundingClientRect()
      const viewport = window.visualViewport
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportBottom =
        viewportTop + (viewport?.height ?? window.innerHeight)
      const safeTop = viewportTop + 8
      const safeBottom = viewportBottom - 8

      if (rect.bottom > safeBottom) {
        window.scrollBy({
          top: rect.bottom - safeBottom,
          behavior: 'smooth',
        })
      } else if (rect.top < safeTop) {
        window.scrollBy({
          top: rect.top - safeTop,
          behavior: 'smooth',
        })
      }

      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, 350)
}
