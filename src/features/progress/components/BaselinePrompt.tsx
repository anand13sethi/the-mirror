import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { BodyCheckinForm } from '@/features/checkins'
import type { BaselineEntry } from '../baseline-entry'

/**
 * The join baseline prompt, and the one place the baseline form opens from the prompt. It shows until
 * the baseline is saved or hidden on this device. Skipping is allowed and the prompt comes back on
 * the next visit. Every field is optional.
 */
export function BaselinePrompt({ entry }: { entry: BaselineEntry }) {
  if (!entry.promptShown) return null

  return (
    <Card>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>Add your baseline</CardTitle>
          <p className="subtitle">
            Record your weight, waist and body fat once, as a starting point. Every field is
            optional.
          </p>
        </div>
      </CardHeader>

      {entry.formOpen ? (
        <BodyCheckinForm isJoin onCancel={entry.closeForm} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={entry.openForm}>Add baseline</Button>
          <Button variant="secondary" onClick={entry.skip}>
            Skip for now
          </Button>
          <Button variant="ghost" onClick={entry.hide}>
            Hide on this device
          </Button>
        </div>
      )}
    </Card>
  )
}
