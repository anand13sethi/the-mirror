import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import type { BaselineEntry } from '../baseline-entry'

/** The Update page's Metrics mode hosts the form. Progress only points at it. */
export const METRICS_PATH = '/update?mode=metrics'

/**
 * A compact, kind prompt for the join baseline. It shows until the baseline is saved or hidden on
 * this device. "Skip for now" hides it for this visit only. Opening the form is a link to the
 * Update page; there is no inline form here.
 */
export function BaselinePrompt({ entry }: { entry: BaselineEntry }) {
  if (!entry.promptShown) return null

  return (
    <div className="grid gap-3 border-t border-border/70 pt-5">
      <div>
        <h3 className="mb-0.5 text-[15px]">Add a starting point</h3>
        <p className="subtitle">
          Weight, waist and body fat, once, so later weeks have something to compare with. Every
          field is optional.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link to={METRICS_PATH}>Add a starting point</Link>
        </Button>
        <Button variant="ghost" size="sm" onClick={entry.skip}>
          Skip for now
        </Button>
        <Button variant="ghost" size="sm" onClick={entry.hide}>
          Hide on this device
        </Button>
      </div>
    </div>
  )
}
