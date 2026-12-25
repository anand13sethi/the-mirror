import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// `globals: false` means Testing Library cannot register its own cleanup.
afterEach(cleanup)
// A password-reset marker belongs to one tab; no test may inherit another's.
if (typeof window !== 'undefined') afterEach(() => window.sessionStorage.clear())

// jsdom does not implement scrolling; React Router's <ScrollRestoration> calls it. (Guarded because
// the database tests in supabase/tests run in the node environment, where there is no window.)
if (typeof window !== 'undefined') window.scrollTo = () => {}
