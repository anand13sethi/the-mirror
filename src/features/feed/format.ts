/** Local date and time, e.g. "15 Dec, 6:40 PM". Invalid input shows a neutral word, not a bad date. */
export function formatPostTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  return date.toLocaleString('en-GB', {
    hour12: true,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}
