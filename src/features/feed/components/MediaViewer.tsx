import { X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useReturnFocus } from '@/components/ui/use-return-focus'

type MediaViewerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  src: string
  /** Real alt text for the photo. */
  alt: string
  author: string
  when: string
  caption: string
}

/**
 * The photo at its original proportions, full screen. A modal dialog (Radix): focus moves in and
 * returns to the photo that opened it, the page behind does not scroll, Escape and a tap outside
 * the photo close it, and the controls stay clear of notches and the home indicator.
 */
export function MediaViewer({
  open,
  onOpenChange,
  src,
  alt,
  author,
  when,
  caption,
}: MediaViewerProps) {
  const returnFocus = useReturnFocus(open)
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-(--z-modal) bg-[#161917]/95 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          onCloseAutoFocus={returnFocus}
          // A tap anywhere that is not the photo, the caption or a button closes the viewer.
          onClick={(event) => {
            if (event.target === event.currentTarget) onOpenChange(false)
          }}
          className="fixed inset-0 z-(--z-modal) flex flex-col text-paper outline-none data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
        >
          <DialogPrimitive.Title className="sr-only">Photo from {author}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {caption || `Photo shared ${when}`}
          </DialogPrimitive.Description>
          <DialogPrimitive.Close
            aria-label="Close photo"
            className="absolute top-[max(12px,env(safe-area-inset-top))] right-[max(12px,env(safe-area-inset-right))] z-10 grid size-11 place-items-center rounded-full bg-black/45 text-paper transition-colors hover:bg-black/65"
          >
            <X aria-hidden="true" className="size-5" />
          </DialogPrimitive.Close>
          <div
            className="flex min-h-0 flex-1 items-center justify-center px-[max(12px,env(safe-area-inset-left))] pt-[max(64px,calc(env(safe-area-inset-top)+52px))]"
            onClick={(event) => {
              if (event.target === event.currentTarget) onOpenChange(false)
            }}
          >
            <img src={src} alt={alt} className="max-h-full max-w-full rounded-lg object-contain" />
          </div>
          <div
            className="px-[max(20px,env(safe-area-inset-left))] pt-4 pb-[max(20px,env(safe-area-inset-bottom))]"
            onClick={(event) => {
              if (event.target === event.currentTarget) onOpenChange(false)
            }}
          >
            <p className="text-[14px] font-medium">
              {author} <span className="font-normal text-sidebar-muted-foreground">· {when}</span>
            </p>
            {caption && (
              <p className="mt-1 line-clamp-3 max-w-[60ch] text-[14px]/[1.45] text-sidebar-foreground">
                {caption}
              </p>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
