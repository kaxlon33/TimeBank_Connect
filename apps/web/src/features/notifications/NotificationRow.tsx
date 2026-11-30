import type { CSSProperties } from 'react'
import { Award, Ban, CheckCheck, CircleCheck, CircleX, Coins, Inbox, Mail, MailOpen, Star, type LucideIcon } from 'lucide-react'
import { relativeTime } from '@/lib/format'
import { staggerDelay } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import type { AppNotification, NotificationType } from '@/types'

const icons: Record<NotificationType, LucideIcon> = {
  request_received: Inbox,
  request_accepted: CircleCheck,
  request_declined: CircleX,
  request_cancelled: Ban,
  request_marked_done: CheckCheck,
  request_completed: Coins,
  review_received: Star,
  badge_awarded: Award,
}

const tints: Record<NotificationType, string> = {
  request_received: 'bg-status-pending-bg text-status-pending',
  request_accepted: 'bg-status-accepted-bg text-status-accepted',
  request_declined: 'bg-status-declined-bg text-status-declined',
  request_cancelled: 'bg-status-cancelled-bg text-status-cancelled',
  request_marked_done: 'bg-status-awaiting-bg text-status-awaiting',
  request_completed: 'bg-status-completed-bg text-status-completed',
  review_received: 'bg-brass/25 text-brass-ink',
  badge_awarded: 'bg-brass/25 text-brass-ink',
}

interface Props {
  notification: AppNotification
  index: number
  onOpen: () => void
  onToggleRead: () => void
}

export function NotificationRow({ notification: n, index, onOpen, onToggleRead }: Props) {
  const Icon = icons[n.type]
  const unread = !n.read_at
  return (
    <li style={{ '--delay': staggerDelay(index) } as CSSProperties} className="tile-in">
      <div
        className={cn(
          'flex items-center gap-1 rounded-2xl pr-2 transition-colors sm:pr-3',
          unread ? 'bg-primary-soft/70 hover:bg-primary-soft' : 'hover:bg-muted/70',
        )}
      >
        <button
          type="button"
          onClick={onOpen}
          className="press flex min-w-0 flex-1 items-start gap-3 rounded-2xl py-3.5 pr-1 pl-3 text-left sm:items-center sm:gap-4 sm:px-5 sm:py-4"
        >
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl sm:size-12 sm:rounded-2xl', tints[n.type])}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn('block text-[15px] leading-snug', unread ? 'font-bold' : 'font-semibold')}>{n.title}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{n.body}</span>
            {/* On phones the time sits under the text, so the words get the full width. */}
            <span className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground sm:hidden">
              {unread ? <span className="size-2 rounded-full bg-wine-700" role="img" aria-label="Unread" /> : null}
              {relativeTime(n.created_at)}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-2 max-sm:hidden">
            <span className="text-xs font-semibold text-muted-foreground">{relativeTime(n.created_at)}</span>
            {unread ? (
              <span className="grid h-5 place-items-center" role="img" aria-label="Unread">
                <span className="size-2.5 rounded-full bg-wine-700" />
              </span>
            ) : (
              <span className="grid h-5 place-items-center text-status-accepted" role="img" aria-label="Read">
                <CheckCheck className="size-[18px]" strokeWidth={2.5} aria-hidden="true" />
              </span>
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={onToggleRead}
          aria-label={unread ? 'Mark as read' : 'Mark as unread'}
          title={unread ? 'Mark as read' : 'Mark as unread'}
          className="press flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs sm:px-2.5 font-bold text-muted-foreground hover:bg-card hover:text-wine-700"
        >
          {unread ? <MailOpen className="size-[18px]" aria-hidden="true" /> : <Mail className="size-[18px]" aria-hidden="true" />}
          <span className="max-sm:sr-only">{unread ? 'Mark read' : 'Mark unread'}</span>
        </button>
      </div>
    </li>
  )
}
