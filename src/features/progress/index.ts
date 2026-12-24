// Public entry of the progress feature: the Progress content, the Home week rows and weigh-in
// reminder, and the goal and export sections of Profile. Check-in forms and data come from the
// checkins feature; this feature arranges them, draws the charts and counts the caller's own days.
// The charts, the goal and the export are loaded only where they are shown, so Home never carries them.
// Body values, progress photos and a weight goal are only ever the caller's own.
import { lazy } from 'react'

export const ProgressScreen = lazy(() =>
  import('./components/ProgressScreen').then((module) => ({ default: module.ProgressScreen })),
)
export const GoalSection = lazy(() =>
  import('./components/GoalSection').then((module) => ({ default: module.GoalSection })),
)
export const ExportSection = lazy(() =>
  import('./components/ExportSection').then((module) => ({ default: module.ExportSection })),
)
export { HomeWeekProgress } from './components/HomeWeekProgress'
export { WeighInDue } from './components/WeighInDue'
export { useBaselineSkipped } from './baseline-entry'
export { ProgressServiceContext } from './hooks/progress-service-context'
export type { ProgressService } from './services'
export type {
  CircleGoal,
  ExportCheckin,
  Goal,
  GoalKind,
  MyDataExport,
  NewGoal,
  ProgressPhoto,
  ReceivedRating,
} from './types'
