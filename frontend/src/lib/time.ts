const dateTime = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** Shown in the user's own time zone. */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** An event starting exactly now has started, as on the server. */
export function hasStarted(startsAt: string, now: number = Date.now()): boolean {
  return Date.parse(startsAt) <= now;
}

/** ISO (UTC) -> value for <input type="datetime-local"> in the user's time zone. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** <input type="datetime-local"> value, read in the user's time zone -> ISO with offset (UTC). */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}
