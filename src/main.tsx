import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/lib/zod-jitless'
import App from '@/app/App'
import { registerPwa } from '@/app/pwa/register-pwa'
import { installPreloadErrorHandler } from '@/app/preload-error'
import '@/styles/globals.css'

installPreloadErrorHandler()
registerPwa()

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error(
    'Root element "#root" was not found. Check that index.html contains <div id="root"></div>.',
  )
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
