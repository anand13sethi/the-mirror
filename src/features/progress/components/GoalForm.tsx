import { useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { toAppError } from '@/lib/errors'
import {
  defaultGoalEnd,
  goalEndBounds,
  GOAL_KIND_INFO,
  goalProblem,
  weightGoalWordsHint,
} from '../goals'
import { GOAL_KINDS } from '../goal-kinds'
import { useSaveGoal } from '../hooks/use-progress'
import type { Goal, GoalKind } from '../types'
import { cn } from '@/lib/utils'

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const

/** A button in a row of choices: the pressed one is filled, so the choice is not colour alone. */
function Choice({
  pressed,
  onClick,
  children,
  className,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'min-h-11 rounded-pill border px-4 text-[14px] font-medium transition-colors',
        pressed
          ? 'border-foreground bg-foreground text-primary-foreground'
          : 'border-input bg-surface text-foreground hover:bg-soft',
        className,
      )}
    >
      {children}
    </button>
  )
}

/**
 * Sets or changes the one personal goal: what, how much, and until when. Changing a goal starts
 * it again from today, and the form says so. A weight goal says it is private; the habit goals say
 * what the circle can see.
 */
export function GoalForm({
  existing,
  today,
  onDone,
}: {
  existing: Goal | null
  today: string
  onDone: () => void
}) {
  const save = useSaveGoal()
  const [kind, setKind] = useState<GoalKind>(existing?.kind ?? 'workout_days')
  const [habitDays, setHabitDays] = useState<number>(
    existing && existing.kind !== 'weight_kg' ? existing.target : 3,
  )
  const [weight, setWeight] = useState(
    existing?.kind === 'weight_kg' ? String(existing.target) : '',
  )
  const [endsOn, setEndsOn] = useState(existing?.endsOn ?? defaultGoalEnd(today))
  const [problem, setProblem] = useState<string | null>(null)
  const bounds = goalEndBounds(today)
  const isWeight = kind === 'weight_kg'

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const target = isWeight ? Number(weight.replace(',', '.')) : habitDays
    const found = goalProblem(
      { kind, target: weight === '' && isWeight ? null : target, endsOn },
      today,
    )
    setProblem(found)
    if (found !== null) return
    try {
      await save.mutateAsync({ kind, target, endsOn })
      toast('Goal saved.')
      onDone()
    } catch (error) {
      setProblem(toAppError(error).message)
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="grid gap-5">
      <div role="group" aria-labelledby="goal-kind-label" className="grid gap-2">
        <Label id="goal-kind-label">What is it?</Label>
        <div className="flex flex-wrap gap-2">
          {GOAL_KINDS.map((option) => (
            <Choice key={option} pressed={kind === option} onClick={() => setKind(option)}>
              {GOAL_KIND_INFO[option].label}
            </Choice>
          ))}
        </div>
        <p className="text-[12px] text-muted-foreground">
          {GOAL_KIND_INFO[kind].visibleToCircle
            ? 'The circle can see this goal and its end date, never your numbers.'
            : weightGoalWordsHint()}
        </p>
      </div>

      {isWeight ? (
        <FormField
          label="Target weight (kg)"
          inputMode="decimal"
          value={weight}
          onChange={(event) => setWeight(event.target.value)}
          autoComplete="off"
        />
      ) : (
        <div role="group" aria-labelledby="goal-days-label" className="grid gap-2">
          <Label id="goal-days-label">Days a week</Label>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((days) => (
              <Choice
                key={days}
                pressed={habitDays === days}
                onClick={() => setHabitDays(days)}
                className="min-w-11 px-0"
              >
                {days}
              </Choice>
            ))}
          </div>
        </div>
      )}

      <FormField
        label="Until"
        type="date"
        value={endsOn}
        min={bounds.min}
        max={bounds.max}
        onChange={(event) => setEndsOn(event.target.value)}
        hint="Up to a year from today."
      />

      {existing && (
        <p className="subtitle text-[13px]">Changing a goal starts counting again from today.</p>
      )}
      {problem && <FormAlert message={problem} />}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={save.isPending} pendingLabel="Saving…">
          Save goal
        </SubmitButton>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
