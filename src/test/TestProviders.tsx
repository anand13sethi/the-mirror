import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { AuthProvider, type AuthService } from '@/features/auth'

type Props = {
  children: ReactNode
  service: AuthService
  queryClient: QueryClient
  /** Defaults to true so the real forms render. */
  isConfigured?: boolean
}

/** The app's provider stack, with a fake auth service. */
export function TestProviders({ children, service, queryClient, isConfigured = true }: Props) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider service={service} isConfigured={isConfigured}>
        {children}
      </AuthProvider>
    </QueryClientProvider>
  )
}
