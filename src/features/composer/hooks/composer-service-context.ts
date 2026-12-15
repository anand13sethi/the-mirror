import { createContext, useContext } from 'react'
import { composerService, type ComposerService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const ComposerServiceContext = createContext<ComposerService>(composerService)

export function useComposerService(): ComposerService {
  return useContext(ComposerServiceContext)
}
