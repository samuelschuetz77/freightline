import { useEffect, useRef, useState } from 'react'
import { PackageSearch } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../components/Feedback'
import { LoadRow } from '../components/LoadRow'
import { MapView } from '../components/map/MapView'
import { Page, PageHeader } from '../components/Page'
import { SearchInput } from '../components/SearchInput'
import { useOpenLoads } from '../hooks/queries'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useLoadInspector } from '../hooks/useLoadInspector'
import { formatDateTime, formatMoney, formatMoneyExact, formatWeight } from '../lib/format'

const DEBOUNCE_MS = 300

/**
 * The dispatcher's Load Board: open loads (Posted or Bidding) from contracts they belong to, as a list beside a map
 * of their routes. Picking a load, in the list or on the map, opens it in the inspector, where the bid form is.
 */
export function LoadBoardPage() {
  useDocumentTitle('Load Board')
  const [params, setParams] = useSearchParams()
  const urlQuery = params.get('q') ?? ''

  // The search box is local state; the URL (and so the query) follows it after a short pause, so a refresh keeps the search.
  const [text, setText] = useState(urlQuery)
  const pushed = useRef(urlQuery)

  useEffect(() => {
    const id = window.setTimeout(() => {
      const next = text.trim()
      if (next === pushed.current) return
      pushed.current = next
      setParams(
        (current) => {
          const copy = new URLSearchParams(current)
          if (next) copy.set('q', next)
          else copy.delete('q')
          return copy
        },
        { replace: true },
      )
    }, DEBOUNCE_MS)
    return () => window.clearTimeout(id)
  }, [text, setParams])

  // The URL changed from outside (back button): follow it.
  useEffect(() => {
    if (urlQuery !== pushed.current) {
      pushed.current = urlQuery
      setText(urlQuery)
    }
  }, [urlQuery])

  const query = useOpenLoads(urlQuery)
  const { openId, open } = useLoadInspector()
  const loads = query.data ?? []
  const selectedId = loads.some((l) => l.id === openId) ? openId : null

  return (
    <Page>
      <PageHeader
        title="Load Board"
        subtitle={
          query.data
            ? `${query.data.length} open ${query.data.length === 1 ? 'load' : 'loads'}${urlQuery ? ` matching “${urlQuery}”` : ''}. Pick one to see it and bid.`
            : 'Open loads you can bid on'
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        <MapView className="h-[38dvh] min-h-[260px] lg:sticky lg:top-6 lg:order-2 lg:h-[calc(100dvh-8.5rem)]" loads={loads} selectedId={selectedId} onSelect={open} />

        <div className="min-w-0 space-y-3">
          <SearchInput label="Search loads" value={text} onChange={setText} placeholder="City, state, commodity, or contract" />

          {query.isPending ? (
            <LoadingBlock label="Loading open loads…" rows={4} className="h-24" />
          ) : query.isError ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} what="the load board" />
          ) : loads.length === 0 ? (
            urlQuery ? (
              <EmptyState
                title={`No loads match “${urlQuery}”`}
                message="Try a different city, state, or commodity."
                action={
                  <Button variant="secondary" onClick={() => setText('')}>
                    Clear search
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={PackageSearch}
                title="No open loads right now"
                message="Loads appear here after a shipper adds you to a contract and posts them. Ask a shipper to add your email to a contract."
              />
            )
          ) : (
            <ul className={`card space-y-0.5 p-1.5 transition-opacity ${query.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={query.isFetching}>
              {loads.map((load) => (
                <li key={load.id}>
                  <LoadRow
                    load={load}
                    showContract
                    trailing={
                      <>
                        <p className="text-[15px] font-semibold tabular-nums text-ink">{formatMoney(load.postedRate)}</p>
                        <p className={`text-xs ${load.myBid ? 'font-medium text-accent-ink' : 'text-ink-3'}`}>
                          {load.myBid ? `You bid ${formatMoneyExact(load.myBid.amount)}` : 'No bid yet'}
                        </p>
                      </>
                    }
                  >
                    <p className="text-xs text-ink-2">
                      {load.commodity} · {formatWeight(load.weightLbs)}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-2">
                      Pickup {formatDateTime(load.pickupAt)} · due{' '}
                      <span className={load.isOverdue ? 'font-medium text-danger' : undefined}>{formatDateTime(load.dueAt)}</span>
                    </p>
                  </LoadRow>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Page>
  )
}
