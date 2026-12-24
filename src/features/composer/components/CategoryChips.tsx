import type { UseFormRegisterReturn } from 'react-hook-form'
import { UPDATE_CATEGORY_LABELS } from '@/features/feed'
import { cn } from '@/lib/utils'

/** Said under the chips when Workout is chosen: what choosing it does. */
export const WORKOUT_HINT = "Marks today's check-in as a workout day."

type CategoryChipsProps = {
  /** From react-hook-form's `register('updateCategory')`. */
  field: UseFormRegisterReturn
  selected: string
  /** Id of the group's label, so the radios are named "Category". */
  labelId: string
  /** Ids of the error line, so the group points at it. */
  describedBy: string | undefined
  invalid: boolean
  hintId: string
}

/**
 * The five update categories as one-tap chips, in one row that wraps. They are real radio buttons
 * (the arrow keys move between them), so a screen reader hears "Category, Workout, 2 of 5". "General
 * update" is chosen to begin with, so a quick post needs no extra tap.
 */
export function CategoryChips({
  field,
  selected,
  labelId,
  describedBy,
  invalid,
  hintId,
}: CategoryChipsProps) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      className="flex flex-wrap gap-2"
    >
      {Object.entries(UPDATE_CATEGORY_LABELS).map(([value, label]) => (
        <label
          key={value}
          className={cn(
            'inline-flex min-h-11 cursor-pointer items-center rounded-pill border border-input bg-surface px-4 text-[14px] font-medium text-foreground transition-colors select-none hover:bg-soft',
            'has-checked:border-transparent has-checked:bg-primary has-checked:text-primary-foreground has-checked:hover:bg-primary/88',
            'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-focus-visible:outline-solid',
          )}
        >
          <input
            type="radio"
            value={value}
            aria-describedby={value === 'workout' && selected === 'workout' ? hintId : undefined}
            className="sr-only"
            {...field}
          />
          {label}
        </label>
      ))}
    </div>
  )
}
