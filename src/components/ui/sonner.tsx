import type { CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

// Dark pill at the bottom centre, like the wireframe toast. Light-only: no theme provider.
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      // Keep toasts clear of the phone BottomNav (see --toast-offset-bottom in globals.css).
      offset={{ bottom: 'var(--toast-offset-bottom)' }}
      mobileOffset={{ bottom: 'var(--toast-offset-bottom)' }}
      style={
        {
          '--normal-bg': 'var(--foreground)',
          '--normal-text': 'var(--primary-foreground)',
          '--normal-border': 'var(--foreground)',
          '--border-radius': 'var(--radius)',
          // Sonner's own stylesheet hardcodes z-index: 999999999 and has no prop for it.
          // An inline style on the toaster wins, which puts it on our scale.
          zIndex: 'var(--z-toast)',
        } as CSSProperties
      }
      toastOptions={{
        classNames: { toast: 'font-sans px-4! py-[11px]! text-[12px]! shadow-none!' },
      }}
      {...props}
    />
  )
}

export { Toaster }
