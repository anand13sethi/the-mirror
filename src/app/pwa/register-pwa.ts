import { toast } from 'sonner'
import { startPwa } from '@/app/pwa/pwa-controller'

const UPDATE_TOAST_ID = 'pwa-update'

export function showUpdatePrompt(reload: () => void, onDismiss: () => void) {
  // A fixed id means sonner replaces a toast with the same id instead of stacking a second one.
  toast('A new version is available', {
    id: UPDATE_TOAST_ID,
    duration: Infinity,
    closeButton: true,
    action: { label: 'Reload', onClick: reload },
    // Fires when the person closes the toast (the X or a swipe), not when Reload is pressed.
    onDismiss,
  })
}

/**
 * Registers the service worker. Production builds only: in dev and in tests this does nothing,
 * and the branch (with the `virtual:pwa-register` import) is removed from dev bundles.
 */
export function registerPwa() {
  if (!import.meta.env.PROD) return
  void import('virtual:pwa-register').then(({ registerSW }) => {
    startPwa({ register: registerSW, showUpdatePrompt })
  })
}
