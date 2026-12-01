/**
 * dateHelper.ts — all business dates are in the shop's local time (the PC's time zone).
 * Never use toISOString() for a calendar date: it is UTC and is a day behind in India until 05:30.
 */
const pad = (n: number) => String(n).padStart(2, '0')

export function localDateIso(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function localTimeIso(d: Date = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Start of the current week (Monday), local time. */
export function weekStartIso(d: Date = new Date()): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
  return localDateIso(m)
}

export function monthStartIso(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`
}

export function yearStartIso(d: Date = new Date()): string {
  return `${d.getFullYear()}-01-01`
}
