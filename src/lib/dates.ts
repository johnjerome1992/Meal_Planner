import {
  addDays,
  addWeeks as addDateFnsWeeks,
  format,
  isValid,
  parseISO,
  startOfWeek,
} from 'date-fns'

export type WeekStartsOn = 0 | 1

function parseLocalDate(value: Date | string): Date {
  const date = typeof value === 'string' ? parseISO(value) : value
  if (!isValid(date)) {
    throw new RangeError(`Invalid date: ${String(value)}`)
  }

  if (
    typeof value === 'string' &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(value) || format(date, 'yyyy-MM-dd') !== value)
  ) {
    throw new RangeError(`Expected a local date in YYYY-MM-DD format: ${value}`)
  }

  return date
}

function toLocalDateString(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function getWeekStart(
  date: Date | string,
  weekStartsOn: WeekStartsOn,
): string {
  return toLocalDateString(
    startOfWeek(parseLocalDate(date), { weekStartsOn }),
  )
}

export function getWeekDays(weekStart: string): string[] {
  const start = parseLocalDate(weekStart)
  return Array.from({ length: 7 }, (_, index) =>
    toLocalDateString(addDays(start, index)),
  )
}

export function formatWeekRange(weekStart: string, locale = 'en'): string {
  const start = parseLocalDate(weekStart)
  const end = addDays(start, 6)
  const crossesYear = start.getFullYear() !== end.getFullYear()
  const formatDate = (date: Date, includeYear: boolean) =>
    new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(includeYear ? { year: 'numeric' as const } : {}),
    }).format(date)

  return `${formatDate(start, crossesYear)} – ${formatDate(end, true)}`
}

export function addWeeks(weekStart: string, weeks = 1): string {
  if (!Number.isInteger(weeks)) {
    throw new RangeError('The number of weeks must be an integer.')
  }
  return toLocalDateString(addDateFnsWeeks(parseLocalDate(weekStart), weeks))
}

export function subtractWeeks(weekStart: string, weeks = 1): string {
  return addWeeks(weekStart, -weeks)
}
