import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { routes } from '@/app/router'
import { AuthProvider } from '@/features/auth'
import { Toaster } from '@/components/ui/sonner'
import { createQueryClient } from '@/lib/query/query-client'
import { persistenceStorage, persistOptions } from '@/lib/query/persist'
import type { ReactNode } from 'react'

const router = createBrowserRouter(routes)
const queryClient = createQueryClient()
const storage = persistenceStorage()

/** The query cache is kept on the device when storage is available (see lib/query/persist.ts). */
function CacheProvider({ client, children }: { client: QueryClient; children: ReactNode }) {
  if (!storage) return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return (
    <PersistQueryClientProvider client={client} persistOptions={persistOptions(storage)}>
      {children}
    </PersistQueryClientProvider>
  )
}

export default function App() {
  return (
    <CacheProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <Toaster />
    </CacheProvider>
  )
}
