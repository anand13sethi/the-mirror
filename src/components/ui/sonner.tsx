import type { CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

// A small ink pill at the bottom centre: calm, readable, short-lived. Light-only: no theme provider.
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      // Keep toasts clear of the pill footer (see --toast-offset-bottom in globals.css).
      offset={{ bottom: 'var(--toast-offset-bottom)' }}
      mobileOffset={{ bottom: 'var(--toast-offset-bottom)' }}
      style={
        {
          '--normal-bg': 'var(--ink)',
          '--normal-text': 'var(--paper)',
          '--normal-border': 'var(--ink)',
          '--border-radius': '22px',
          // Sonner's own stylesheet hardcodes z-index: 999999999 and has no prop for it.
          // An inline style on the toaster wins, which puts it on our scale.
          zIndex: 'var(--z-toast)',
        } as CSSProperties
      }
      toastOptions={{
        classNames: { toast: 'font-sans px-5! py-3! text-[13px]! shadow-float!' },
      }}
      {...props}
    />
  )
}

export { Toaster }
