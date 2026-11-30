import { Loader2 } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { cn } from '@/lib/utils'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  busy?: boolean
  /** Red for things that cannot be undone. */
  danger?: boolean
}

/** A styled yes-or-no dialog, used instead of the browser's plain pop-up. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm, busy = false, danger = false }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-wine-900/55 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[28px] bg-popover p-6 shadow-raised outline-none sm:p-7 data-[state=open]:animate-in data-[state=open]:zoom-in-95">
          <Dialog.Title className="font-heading text-2xl leading-tight font-bold tracking-[-0.03em]">{title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</Dialog.Description>

          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Dialog.Close
              disabled={busy}
              className="press h-12 rounded-2xl border px-5 text-sm font-bold hover:bg-secondary disabled:opacity-60"
            >
              Cancel
            </Dialog.Close>
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className={cn(
                'press flex h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white disabled:opacity-60',
                danger ? 'bg-negative hover:opacity-90' : 'bg-wine-700 text-wine-on hover:bg-wine-600',
              )}
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
