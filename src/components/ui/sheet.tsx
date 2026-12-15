import { X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { createContext, use, useState } from 'react'
import type * as React from 'react'
import { useReturnFocus } from '@/components/ui/use-return-focus'
import { cn } from '@/lib/utils'

/**
 * A sheet: a bottom sheet on phones and a centred panel from the `sm` breakpoint. It is a modal
 * dialog (Radix): focus is trapped inside, the page behind does not scroll, Escape and a tap on
 * the dim area close it, and focus returns to what opened it.
 */
const ReturnFocusContext = createContext<(event: Event) => void>(() => undefined)

function Sheet({
  open,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen ?? false)
  const isOpen = open ?? uncontrolled
  const returnFocus = useReturnFocus(isOpen)
  return (
    <ReturnFocusContext value={returnFocus}>
      <DialogPrimitive.Root
        open={isOpen}
        onOpenChange={(next) => {
          if (open === undefined) setUncontrolled(next)
          onOpenChange?.(next)
        }}
        {...props}
      />
    </ReturnFocusContext>
  )
}
const SheetTrigger = DialogPrimitive.Trigger
const SheetClose = DialogPrimitive.Close

type SheetContentProps = Omit<React.ComponentProps<typeof DialogPrimitive.Content>, 'title'> & {
  /** The accessible name and the visible heading. */
  title: string
  /** One line under the title. Also the accessible description. */
  description?: string
  /** Panel width from the `sm` breakpoint up. */
  width?: 'md' | 'lg'
}

function SheetContent({
  title,
  description,
  width = 'md',
  className,
  children,
  ...props
}: SheetContentProps) {
  const onCloseAutoFocus = use(ReturnFocusContext)
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot="sheet-overlay"
        className="fixed inset-0 z-(--z-modal) bg-ink/45 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
      />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        // Without a description, say so explicitly: Radix would otherwise warn about a missing one.
        {...(description ? {} : { 'aria-describedby': undefined })}
        onCloseAutoFocus={onCloseAutoFocus}
        className={cn(
          'fixed inset-x-0 bottom-0 z-(--z-modal) flex max-h-[min(90dvh,860px)] flex-col rounded-t-[28px] bg-background shadow-modal outline-none data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[min(86dvh,860px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px]',
          width === 'md' ? 'sm:w-[min(92vw,540px)]' : 'sm:w-[min(92vw,680px)]',
          className,
        )}
        {...props}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
          <div className="min-w-0">
            <DialogPrimitive.Title className="font-display text-[26px]/[1.1] font-medium tracking-[-0.02em]">
              {title}
            </DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="subtitle mt-1">
                {description}
              </DialogPrimitive.Description>
            ) : null}
          </div>
          <DialogPrimitive.Close
            aria-label="Close"
            className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-soft hover:text-foreground"
          >
            <X aria-hidden="true" className="size-5" />
          </DialogPrimitive.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-[calc(24px+env(safe-area-inset-bottom))] sm:px-7">
          {children}
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export { Sheet, SheetClose, SheetContent, SheetTrigger }
