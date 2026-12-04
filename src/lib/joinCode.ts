const JOIN_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/

export function normalizeJoinCode(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase()
}

export function isValidJoinCode(value: string): boolean {
  return JOIN_CODE_PATTERN.test(normalizeJoinCode(value))
}

export function formatJoinCode(value: string): string {
  const normalized = normalizeJoinCode(value)
  return normalized.match(/.{1,4}/g)?.join('-') ?? ''
}
