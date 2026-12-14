import { Columns3, Map as MapIcon, PackagePlus, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BoardColumn } from '../components/BoardColumn'
import { Button } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ContractForm } from '../components/ContractForm'
import { EmptyState, ErrorState, LoadingBlock } from '../components/Feedback'
import { FilterBar, driverOptions, filterLoads, hasActiveFilters, readFilters, type BoardFilters } from '../components/FilterBar'
import { LoadForm } from '../components/LoadForm'
import { LoadRow } from '../components/LoadRow'
import { MapView } from '../components/map/MapView'
import { MembersPanel } from '../components/MembersPanel'
import { Menu } from '../components/Menu'
import { Page, PageHeader } from '../components/Page'
import { Segmented } from '../components/Segmented'
import { StatsStrip } from '../components/StatsStrip'
import { TruckProgress } from '../components/TruckProgress'
import { useToast } from '../context/ToastContext'
import { useDeleteContract } from '../hooks/mutations'
import { useContract, useContractLoads } from '../hooks/queries'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { errorMessage } from '../hooks/useErrorMessage'
import { useLoadInspector } from '../hooks/useLoadInspector'
import { ApiError } from '../lib/api'
import { formatDate, formatMoney } from '../lib/format'
import { STATUSES } from '../lib/meta'

type View = 'board' | 'map'
const FILTER_KEYS: (keyof BoardFilters)[] = ['status', 'priority', 'driver', 'q']

/**
 * One contract: its numbers, then its loads as a five-column board or on the map. The filters and the view live
 * in the URL (?status=Booked&priority=Hot&view=map), so a refresh or a shared link keeps them. The data comes
 * from TanStack Query and the live connection refetches it whenever the other account changes something.
 */
export function ContractPage() {
  const params = useParams()
  const contractId = Number(params.contractId)
  const navigate = useNavigate()
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const { openId, open } = useLoadInspector()

  const contractQuery = useContract(contractId)
  const loadsQuery = useContractLoads(contractId)
  const remove = useDeleteContract()

  const [postOpen, setPostOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const detail = contractQuery.data
  const contract = detail?.contract
  const loads = loadsQuery.data

  useDocumentTitle(contract?.name ?? 'Contract')

  const view: View = searchParams.get('view') === 'map' ? 'map' : 'board'
  const filters = readFilters(searchParams)
  const filtersKey = FILTER_KEYS.map((k) => filters[k]).join('|')

  const visible = useMemo(() => (loads ? filterLoads(loads, filters) : []),
    // `filters` is rebuilt from the URL on every render; its string form is the stable thing to depend on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loads, filtersKey])
  const drivers = useMemo(() => (loads ? driverOptions(loads) : []), [loads])

  const patchParams = (patch: Record<string, string>) => {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setSearchParams(next, { replace: true })
  }
  const clearFilters = () => patchParams({ status: '', priority: '', driver: '', q: '' })

  if (!Number.isFinite(contractId)) {
    return (
      <Page>
        <ErrorState error={new ApiError('That contract does not exist.', 404)} />
      </Page>
    )
  }

  const failure =
    (contractQuery.isError && !contract ? contractQuery.error : null) ??
    (loadsQuery.isError && !loads ? loadsQuery.error : null)
  if (failure) {
    return (
      <Page className="pt-16">
        <ErrorState
          error={failure}
          what="this contract"
          onRetry={() => {
            void contractQuery.refetch()
            void loadsQuery.refetch()
          }}
        />
      </Page>
    )
  }

  if (!contract || !loads || !detail) {
    return (
      <Page>
        <LoadingBlock label="Loading the contract…" rows={3} className="h-28" />
      </Page>
    )
  }

  const confirmDelete = async () => {
    setDeleteError('')
    try {
      await remove.mutateAsync(contract.id)
      toast.success(`"${contract.name}" was deleted.`)
      navigate('/', { replace: true })
    } catch (error) {
      setDeleteError(errorMessage(error))
    }
  }

  const filtered = hasActiveFilters(filters)
  const selectedId = visible.some((l) => l.id === openId) ? openId : null

  return (
    <Page>
      <PageHeader
        title={contract.name}
        subtitle={`${contract.customer} · ${formatDate(contract.startDate)} – ${formatDate(contract.endDate)}${contract.isOwner ? '' : ` · Shipper: ${contract.ownerName}`}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setTeamOpen(true)}>
              <Users aria-hidden className="h-4 w-4" />
              Team
              <span className="tabular-nums text-ink-2">{detail.members.length + 1}</span>
            </Button>
            {contract.isOwner && (
              <>
                <Menu
                  label="Contract actions"
                  triggerClassName="inline-flex h-10 w-10 items-center justify-center rounded-full bg-fill text-ink transition-colors hover:bg-fill-2"
                  items={[
                    { label: 'Edit contract', icon: Pencil, onSelect: () => setEditOpen(true) },
                    {
                      label: 'Delete contract',
                      icon: Trash2,
                      danger: true,
                      onSelect: () => {
                        setDeleteError('')
                        setDeleteOpen(true)
                      },
                    },
                  ]}
                />
                <Button onClick={() => setPostOpen(true)}>
                  <Plus aria-hidden className="h-4 w-4" />
                  Post load
                </Button>
              </>
            )}
          </>
        }
      />

      {contract.description && <p className="max-w-3xl text-sm text-ink-2">{contract.description}</p>}

      <StatsStrip stats={contract.stats} revenueLabel={contract.isOwner ? 'Booked revenue' : 'Your booked revenue'} />

      {loads.length === 0 ? (
        <EmptyState
          icon={PackagePlus}
          title="No loads yet"
          message={
            contract.isOwner
              ? 'Post the first load for this contract. Dispatchers on the contract will see it on their Load Board and can bid on it.'
              : 'The shipper has not posted any loads for this contract yet. New loads show up here by themselves.'
          }
          action={contract.isOwner ? <Button onClick={() => setPostOpen(true)}>Post load</Button> : undefined}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
            <Segmented<View>
              label="View"
              value={view}
              onChange={(v) => patchParams({ view: v === 'map' ? 'map' : '' })}
              options={[
                { value: 'board', label: 'Board', icon: Columns3 },
                { value: 'map', label: 'Map', icon: MapIcon },
              ]}
            />
            <FilterBar filters={filters} onChange={patchParams} drivers={drivers} onClear={clearFilters} shown={visible.length} total={loads.length} />
          </div>

          {filtered && visible.length === 0 ? (
            <EmptyState
              title="No loads match these filters"
              message="Try a different status, priority, driver, or search."
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : view === 'board' ? (
            <div className="thin-scroll -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
              {STATUSES.map((status) => (
                <BoardColumn key={status} status={status} loads={visible.filter((l) => l.status === status)} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
              <MapView className="h-[44dvh] min-h-[300px] lg:sticky lg:top-6 lg:order-2 lg:h-[calc(100dvh-19rem)] lg:min-h-[460px]" loads={visible} selectedId={selectedId} onSelect={open} />
              <ul aria-label="Loads on the map" className="card space-y-0.5 self-start p-1.5">
                {visible.map((load) => (
                  <li key={load.id}>
                    <LoadRow load={load} trailing={<span className="text-[13px] font-semibold tabular-nums text-ink">{formatMoney(load.acceptedAmount ?? load.postedRate)}</span>}>
                      {load.status === 'InTransit' && <TruckProgress load={load} compact />}
                    </LoadRow>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <LoadForm open={postOpen} onClose={() => setPostOpen(false)} contractId={contract.id} />
      <ContractForm open={editOpen} onClose={() => setEditOpen(false)} contract={contract} />
      <MembersPanel
        open={teamOpen}
        onClose={() => setTeamOpen(false)}
        contractId={contract.id}
        members={detail.members}
        isOwner={contract.isOwner}
        ownerName={contract.ownerName}
      />
      <ConfirmDialog
        open={deleteOpen}
        title="Delete this contract?"
        confirmLabel="Delete contract"
        busy={remove.isPending}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      >
        <p>
          <strong>{contract.name}</strong> and all of its loads, bids, and documents will be permanently deleted. This can't be undone.
        </p>
        <p>A contract with a load in transit can't be deleted until that load is delivered.</p>
      </ConfirmDialog>
    </Page>
  )
}
