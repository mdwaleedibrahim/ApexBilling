/** Reminder numbering is saved only once a reminder really went out (or the user finished it by hand). */
let pendingReminderCommit: (() => void) | null = null
export function commitPendingReminder() {
  const fn = pendingReminderCommit
  pendingReminderCommit = null
  fn?.()
}
export function discardPendingReminder() { pendingReminderCommit = null }
export function setPendingReminderCommit(fn: (() => void) | null) { pendingReminderCommit = fn }
