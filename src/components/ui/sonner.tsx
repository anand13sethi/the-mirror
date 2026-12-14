import type { CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

// Dark pill at the bottom centre, like the wireframe toast. Light-only: no theme provider.
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      style={
        {
          '--normal-bg': 'var(--foreground)',
          '--normal-text': 'var(--primary-foreground)',
          '--normal-border': 'var(--foreground)',
          '--border-radius': 'var(--radius)',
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
