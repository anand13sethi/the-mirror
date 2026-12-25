import { config } from 'zod/v4/core'

// Zod would otherwise probe `new Function` once, which the Content-Security-Policy reports as a blocked eval.
// Imported first in main.tsx: schemas built while other modules load already read this setting.
config({ jitless: true })
