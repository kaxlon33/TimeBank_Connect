import { useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Inbox } from 'lucide-react'
import { toast } from 'sonner'
import { RequestDetail } from '@/features/requests/RequestDetail'
import { RequestRow } from '@/features/requests/RequestRow'
import { ReviewDialog } from '@/features/requests/ReviewDialog'
import { actionMessages, groupMeta, groupOf, otherParty, type Action, type Box, type Group } from '@/features/requests/status'
import { api, ApiError, sessionStore } from '@/lib/api'
import { useAsync } from '@/lib/hooks'
import { formatCredits } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { HelpRequest } from '@/types'

type Tab = Box | 'progress'

const TABS: { id: Tab; label: string }[] = [
  { id: 'received', label: 'Received' },
  { id: 'sent', label: 'Sent' },
  { id: 'progress', label: 'In progress' },
]
const GROUPS: Group[] = ['needs', 'progress', 'done']

/** Which requests each tab shows. Finished, declined and cancelled ones never appear here. */
const SHOWN: Record<Tab, (r: HelpRequest) => boolean> = {
  // Asked of me and not yet accepted.
  received: (r) => r.status === 'pending',
  // Asked by me and still waiting for an answer. Once they accept, it moves to In progress.
  sent: (r) => r.status === 'pending',
  // Accepted and under way, or the session is marked done and only the credit payment is left.
  progress: (r) => r.status === 'accepted' || r.status === 'awaiting_confirmation',
}

const newestFirst = (a: HelpRequest, b: HelpRequest) => b.created_at.localeCompare(a.created_at)

/** Placeholder rows shaped like the real request rows: photo, two text lines and a status pill. */
function ListSkeleton() {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading requests">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex items-center gap-3.5 rounded-[22px] border bg-card p-3">
          <div className="skeleton-shimmer size-16 shrink-0 rounded-2xl" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="skeleton-shimmer h-3.5 w-2/5 rounded-full" />
            <div className="skeleton-shimmer h-3 w-3/5 rounded-full" />
            <div className="skeleton-shimmer h-3 w-1/3 rounded-full" />
          </div>
          <div className="skeleton-shimmer h-6 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  )
}

/** Placeholder for the detail card on the right, so the page keeps its shape while it loads. */
function DetailSkeleton() {
  return (
    <div className="overflow-hidden rounded-[28px] border bg-card shadow-card" aria-hidden="true">
      <div className="skeleton-shimmer h-48 sm:h-56" />
      <div className="space-y-4 p-5 sm:p-8">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="skeleton-shimmer h-24 rounded-2xl" />
          <div className="skeleton-shimmer h-24 rounded-2xl" />
          <div className="skeleton-shimmer h-24 rounded-2xl" />
        </div>
        <div className="skeleton-shimmer h-16 rounded-2xl" />
        <div className="skeleton-shimmer h-28 rounded-2xl" />
      </div>
    </div>
  )
}

export function RequestsPage() {
  const { me } = useSyncExternalStore(sessionStore.subscribe, sessionStore.getSnapshot)
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>(params.get('box') === 'sent' ? 'sent' : 'received')
  // A link from "request sent" opens the Sent tab with that request already open.
  const [selectedId, setSelectedId] = useState<number | null>(() => Number(params.get('request')) || null)
  const [mobileOpen, setMobileOpen] = useState(() => Boolean(params.get('request')))
  const [busy, setBusy] = useState<Action | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reviewId, setReviewId] = useState<number | null>(null)

  // Keyed by the signed-in member, so the lists and counts reload when someone else signs in.
  const received = useAsync(() => api.getRequests('received'), `received-${me.id}`)
  const sent = useAsync(() => api.getRequests('sent'), `sent-${me.id}`)

  // Opening the page counts as having seen new requests, so the green dot on the nav link clears.
  useEffect(() => {
    void api.markNewRequestsRead().catch(() => undefined)
  }, [])

  // Which side a request is on, for the signed-in member: I am the helper on Received, the requester on Sent.
  const boxOf = (r: HelpRequest): Box => (r.provider.id === me.id ? 'received' : 'sent')

  const sources = tab === 'progress' ? [received, sent] : [tab === 'received' ? received : sent]
  const loading = sources.some((s) => s.status === 'loading')
  const failed = sources.find((s) => s.status === 'error')
  const ready = sources.every((s) => s.status === 'success')

  const receivedList = (received.data ?? []).filter(SHOWN.received)
  const sentList = (sent.data ?? []).filter(SHOWN.sent)
  const progressList = [...(received.data ?? []), ...(sent.data ?? [])].filter(SHOWN.progress).sort(newestFirst)
  const list: HelpRequest[] = !ready ? [] : tab === 'progress' ? progressList : tab === 'received' ? receivedList : sentList

  const selected =
    list.find((r) => r.id === selectedId) ?? list.find((r) => groupOf(r, boxOf(r)) === 'needs') ?? list[0] ?? null
  const reviewTarget =
    reviewId === null
      ? null
      : [...(received.data ?? []), ...(sent.data ?? [])].find((r) => r.id === reviewId) ?? null

  const waiting = [...receivedList, ...sentList].filter((r) => groupOf(r, boxOf(r)) === 'needs').length

  const counts: Record<Tab, number | null> = {
    received: received.data ? receivedList.length : null,
    sent: sent.data ? sentList.length : null,
    progress: received.data && sent.data ? progressList.length : null,
  }

  // Sessions the helper has marked done that I (the requester) still have to confirm and pay.
  const dueToPay = (sent.data ?? []).filter((r) => r.status === 'awaiting_confirmation')

  // Green dots: something new waiting on Received, and a payment waiting on In progress.
  const dots: Record<Tab, boolean> = {
    received: receivedList.length > 0,
    sent: false,
    progress: dueToPay.length > 0,
  }

  function patch(updated: HelpRequest) {
    const swap = (l: HelpRequest[]) => l.map((x) => (x.id === updated.id ? updated : x))
    received.setData(swap)
    sent.setData(swap)
  }

  async function act(r: HelpRequest, action: Action) {
    setBusy(action)
    setError(null)
    try {
      const updated = action === 'confirm' ? await api.confirmRequest(r.id) : await api.respondToRequest(r.id, action)
      patch(updated)
      toast.success(actionMessages[action])
      if (action === 'confirm') setReviewId(updated.id)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  async function removeFromList(r: HelpRequest) {
    setError(null)
    try {
      await api.hideRequest(r.id)
      const gone = (l: HelpRequest[]) => l.filter((x) => x.id !== r.id)
      received.setData(gone)
      sent.setData(gone)
      setSelectedId(null)
      toast.success('Removed from your list')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    }
  }

  async function submitReview(rating: number, comment: string) {
    if (!reviewTarget) return
    await api.submitReview(reviewTarget.id, rating, comment)
    patch({ ...reviewTarget, reviewed_by_me: true })
    toast.success('Thanks for your review')
  }

  const switchTab = (next: Tab) => {
    setTab(next)
    setSelectedId(null)
    setMobileOpen(false)
    setError(null)
  }

  const tabIndex = TABS.findIndex((t) => t.id === tab)

  const renderRow = (r: HelpRequest, index: number) => (
    <RequestRow
      key={r.id}
      request={r}
      box={boxOf(r)}
      index={index}
      selected={selected?.id === r.id}
      onSelect={() => {
        setSelectedId(r.id)
        setMobileOpen(true)
        setError(null)
      }}
    />
  )

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pt-2 pb-32 sm:px-8 lg:pb-16">
      <header className="tile-in flex flex-col gap-5 pt-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-wine-700" aria-live="polite">
            {received.status === 'success' && sent.status === 'success'
              ? waiting
                ? `${waiting} ${waiting === 1 ? 'exchange needs' : 'exchanges need'} you today`
                : 'You are all caught up'
              : 'Your exchanges'}
          </p>
          <h1 className="font-heading mt-1.5 text-[clamp(2.4rem,5.2vw,4rem)] leading-[0.98] font-bold tracking-[-0.045em]">Requests</h1>
        </div>

        <div role="group" aria-label="Request tabs" className="relative grid h-14 w-full grid-cols-3 rounded-full border bg-card p-1.5 sm:w-[420px]">
          <span
            aria-hidden="true"
            className="seg-thumb absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-0.75rem)/3)] rounded-full bg-wine-800"
            style={{ '--seg-index': tabIndex } as CSSProperties}
          />
          {TABS.map(({ id, label }) => {
            const on = tab === id
            const total = counts[id]
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => switchTab(id)}
                className={cn(
                  'relative flex items-center justify-center gap-1.5 rounded-full text-sm font-bold transition-colors duration-200',
                  on ? 'text-wine-on' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
                <span className={cn('text-xs font-semibold tabular-nums', on ? 'text-wine-on/80' : 'text-muted-foreground')} aria-label={`${total ?? 0} requests`}>
                  {total ?? '–'}
                </span>
                {dots[id] ? <span aria-label="Needs your attention" className="size-2 rounded-full bg-emerald-500" /> : null}
              </button>
            )
          })}
        </div>
      </header>

      {tab === 'progress' && dueToPay.length > 0 ? (
        <div role="alert" className="mt-6 flex flex-col gap-3 rounded-[22px] border border-brass bg-brass/15 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-bold">
            {dueToPay[0].provider.name.split(' ')[0]} marked “{dueToPay[0].skill.title}” as done. Confirm and pay{' '}
            {formatCredits(dueToPay[0].credits)} {dueToPay[0].credits === 1 ? 'credit' : 'credits'} to finish.
          </p>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              // Open that request so any error shows beside it, then confirm and pay.
              setSelectedId(dueToPay[0].id)
              setMobileOpen(true)
              void act(dueToPay[0], 'confirm')
            }}
            className="press h-11 shrink-0 rounded-2xl bg-wine-700 px-5 text-sm font-bold text-wine-on hover:bg-wine-600"
          >
            Confirm and pay
          </button>
        </div>
      ) : null}

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(340px,460px)_minmax(0,1fr)] lg:items-start">
        <section aria-label="Requests list" className={cn(mobileOpen && 'hidden lg:block')}>
          {loading ? (
            <ListSkeleton />
          ) : failed?.status === 'error' ? (
            <div role="alert" className="rounded-[28px] border bg-card p-8 text-center">
              <p className="font-heading text-2xl font-bold tracking-[-0.03em]">We couldn’t load requests</p>
              <p className="mt-2 text-sm text-muted-foreground">{failed.error.message}</p>
              <button
                type="button"
                onClick={failed.reload}
                className="press mt-5 h-12 rounded-2xl bg-wine-700 px-6 text-sm font-bold text-wine-on hover:bg-wine-600"
              >
                Try again
              </button>
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-[28px] border bg-card p-10 text-center">
              <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-primary-soft text-wine-700">
                <Inbox className="size-7" aria-hidden="true" />
              </span>
              <p className="font-heading mt-5 text-2xl font-bold tracking-[-0.03em]">
                {tab === 'received' ? 'No requests yet' : tab === 'sent' ? 'You haven’t asked for help yet' : 'Nothing in progress'}
              </p>
              <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">
                {tab === 'received'
                  ? 'When a neighbour asks for one of your skills, it appears here.'
                  : tab === 'sent'
                    ? 'Find a skill you need and send your first request.'
                    : 'Requests you are waiting on, or need to answer, show here until they are finished.'}
              </p>
              {tab !== 'progress' ? (
                <Link
                  to={tab === 'received' ? '/my-skills' : '/'}
                  className="press mt-6 inline-flex h-12 items-center rounded-2xl bg-wine-700 px-6 text-sm font-bold text-wine-on hover:bg-wine-600"
                >
                  {tab === 'received' ? 'Post a skill' : 'Browse skills'}
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Sent and In progress are plain lists with no sub-headings. */}
              {tab !== 'received' ? <div className="space-y-2.5">{list.map((r, i) => renderRow(r, i))}</div> : null}
              {tab === 'received' && GROUPS.map((g) => {
                const rows = list.filter((r) => groupOf(r, boxOf(r)) === g)
                if (!rows.length) return null
                return (
                  <div key={g} role="group" aria-label={groupMeta[g].label}>
                    <p className="mb-2.5 flex items-center gap-2 px-1 text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
                      <span aria-hidden="true" className={cn('size-2 rounded-full', groupMeta[g].dot)} />
                      {groupMeta[g].label}
                      <span className="font-semibold">{rows.length}</span>
                    </p>
                    <div className="space-y-2.5">{rows.map((r, i) => renderRow(r, i))}</div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <div className={cn('lg:sticky lg:top-24', !mobileOpen && 'hidden lg:block')}>
          {!selected && loading ? <DetailSkeleton /> : null}
          {selected ? (
            <RequestDetail
              key={selected.id}
              request={selected}
              box={boxOf(selected)}
              balance={me.credit_balance}
              busy={busy}
              error={error}
              onAction={(a) => act(selected, a)}
              onRemove={() => removeFromList(selected)}
              onReview={() => setReviewId(selected.id)}
              onBack={() => setMobileOpen(false)}
            />
          ) : null}
        </div>
      </div>

      {reviewTarget ? (
        <ReviewDialog
          open
          onOpenChange={(open) => !open && setReviewId(null)}
          name={otherParty(reviewTarget, boxOf(reviewTarget)).name}
          skillTitle={reviewTarget.skill.title}
          onSubmit={submitReview}
        />
      ) : null}
    </div>
  )
}
