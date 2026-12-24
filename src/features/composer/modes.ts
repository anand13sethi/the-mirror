/** The four things the Update page does. The URL carries the mode: `/update?mode=metrics`. */
export type UpdateMode = 'update' | 'showing-off' | 'poll' | 'metrics'

export const UPDATE_MODES: { value: UpdateMode; label: string }[] = [
  { value: 'update', label: 'Update' },
  { value: 'showing-off', label: 'Showing Off' },
  { value: 'poll', label: 'Poll' },
  { value: 'metrics', label: 'Metrics' },
]

/** Anything that is not a known mode (missing, misspelt, hand-edited) is the default, Update. */
export function parseMode(value: string | null): UpdateMode {
  return UPDATE_MODES.find((mode) => mode.value === value)?.value ?? 'update'
}
