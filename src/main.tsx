import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '@/app/App'
import { installPreloadErrorHandler } from '@/app/preload-error'
import '@/styles/globals.css'

installPreloadErrorHandler()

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
