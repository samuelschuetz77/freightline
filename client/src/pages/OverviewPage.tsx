import { FolderPlus, Navigation, Plus } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ContractCard } from '../components/ContractCard'
import { ContractForm } from '../components/ContractForm'
import { Button } from '../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../components/Feedback'
import { LoadRow } from '../components/LoadRow'
import { MapView } from '../components/map/MapView'
import { Page, PageHeader, SectionTitle } from '../components/Page'
import { StatsStrip } from '../components/StatsStrip'
import { TruckProgress } from '../components/TruckProgress'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDeleteContract } from '../hooks/mutations'
import { useContracts, useDashboard } from '../hooks/queries'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { errorMessage } from '../hooks/useErrorMessage'
import { useLoadInspector } from '../hooks/useLoadInspector'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { Contract, Load } from '../lib/types'

/** The trucks on the road right now, as a list. It floats over the map on a wide screen and sits under it on a phone. */
function OnTheRoad({ loads, isShipper }: { loads: Load[]; isShipper: boolean }) {
  // A shipper sees who is hauling their load. A dispatcher sees which of the trucks are their own.
  const who = (load: Load) => {
    if (!load.driver) return null
    if (isShipper) return `Driver: ${load.driver.name}`
    return load.isWinner ? `Your truck · ${load.driver.name}` : `Another carrier · ${load.driver.name}`
  }
  return (
    <ul className="space-y-0.5">
      {loads.map((load) => (
        <li key={load.id}>
          <LoadRow load={load} showContract>
            <p className="mb-2 text-xs text-ink-2">{who(load)}</p>
            <TruckProgress load={load} compact />
          </LoadRow>
        </li>
      ))}
    </ul>
  )
}

/**
 * The home page for both roles: a live map of every truck on the road, the numbers across all contracts, and the
 * contracts themselves. Creating, editing and deleting a contract all happen here.
 */
export function OverviewPage() {
  useDocumentTitle('Overview')
  const { user } = useAuth()
  const toast = useToast()
  const dashboard = useDashboard()
  const contracts = useContracts()
  const remove = useDeleteContract()
  const { openId, open } = useLoadInspector()
  const wide = useMediaQuery('(min-width: 900px)')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Contract | undefined>()
  const [deleting, setDeleting] = useState<Contract | null>(null)
  const [deleteError, setDeleteError] = useState('')

  const isShipper = user?.role === 'Shipper'
  const firstName = user?.name.split(' ')[0] ?? ''

  const openCreate = () => {
    setEditing(undefined)
    setFormOpen(true)
  }
  const openEdit = (contract: Contract) => {
    setEditing(contract)
    setFormOpen(true)
  }
  const closeDelete = () => {
    setDeleting(null)
    setDeleteError('')
  }
  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteError('')
    try {
      await remove.mutateAsync(deleting.id)
      toast.success(`"${deleting.name}" was deleted.`)
      closeDelete()
    } catch (error) {
      setDeleteError(errorMessage(error))
    }
  }

  const data = dashboard.data
  const list = contracts.data
  const trucks = data?.inTransit ?? []
  const selectedId = trucks.some((l) => l.id === openId) ? openId : null
  const floating = wide && trucks.length > 0
  const roadTitle = isShipper ? 'Your loads on the road' : 'On the road'
  const roadCount = isShipper ? `${trucks.length} of your loads` : `${trucks.length} ${trucks.length === 1 ? 'truck' : 'trucks'}`

  return (
    <Page>
      <PageHeader
        title="Overview"
        subtitle={
          isShipper
            ? `Welcome back, ${firstName}. Your contracts, the loads you posted, and the trucks hauling them right now.`
            : `Welcome back, ${firstName}. The contracts you are on and every truck hauling their loads right now.`
        }
        actions={
          isShipper && (
            <Button onClick={openCreate}>
              <Plus aria-hidden className="h-4 w-4" />
              New contract
            </Button>
          )
        }
      />

      {dashboard.isPending && <LoadingBlock label="Loading the overview…" rows={2} className="h-40" />}
      {dashboard.isError && <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} what="the overview" />}

      {data && data.contractCount === 0 && (
        <EmptyState
          icon={FolderPlus}
          title="You are not on any contract yet"
          message={
            isShipper
              ? 'Create a contract for a delivery run, then post loads in it and add a dispatcher to bid on them.'
              : 'Ask a shipper to add you to a contract using your email address. Their loads will show up on your Load Board.'
          }
          action={isShipper ? <Button onClick={openCreate}>Create your first contract</Button> : undefined}
        />
      )}

      {data && data.contractCount > 0 && (
        <>
          <section aria-labelledby="road-heading" className="space-y-3">
            <MapView
              className="h-[46dvh] max-h-[560px] min-h-[320px]"
              loads={trucks}
              selectedId={selectedId}
              onSelect={open}
              padding={{ top: 56, bottom: 56, right: 56, left: floating ? 400 : 56 }}
            >
              {floating ? (
                <div className="glass thin-scroll absolute bottom-3 left-3 top-3 w-[340px] overflow-y-auto rounded-2xl shadow-float">
                  <div className="glass sticky top-0 z-10 px-4 pb-2 pt-3.5">
                    <SectionTitle id="road-heading" aside={roadCount}>
                      {roadTitle}
                    </SectionTitle>
                  </div>
                  <div className="px-1.5 pb-1.5">
                    <OnTheRoad loads={trucks} isShipper={isShipper} />
                  </div>
                </div>
              ) : (
                trucks.length === 0 && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                    <div className="glass max-w-xs rounded-2xl px-5 py-4 text-center shadow-float">
                      <Navigation aria-hidden className="mx-auto mb-2 h-5 w-5 text-ink-2" />
                      <h2 id="road-heading" className="text-[15px] font-semibold text-ink">
                        {isShipper ? 'None of your loads are on the road' : 'No trucks on the road'}
                      </h2>
                      <p className="mt-0.5 text-[13px] text-ink-2">
                        {isShipper
                          ? 'When a dispatcher starts the trip for a load you posted, its truck shows up here and moves along its route.'
                          : 'When a trip starts on one of your contracts, the truck shows up here and moves along its route.'}
                      </p>
                    </div>
                  </div>
                )
              )}
            </MapView>

            {!wide && trucks.length > 0 && (
              <div className="card p-1.5">
                <div className="px-3 pb-1 pt-2.5">
                  <SectionTitle id="road-heading" aside={roadCount}>
                    {roadTitle}
                  </SectionTitle>
                </div>
                <OnTheRoad loads={trucks} isShipper={isShipper} />
              </div>
            )}
          </section>

          <StatsStrip stats={data.stats} revenueLabel={isShipper ? 'Booked revenue' : 'Your booked revenue'} />

          <section aria-labelledby="contracts-heading" className="space-y-3 pt-2">
            <SectionTitle id="contracts-heading" aside={list && `${list.length} ${list.length === 1 ? 'contract' : 'contracts'}`}>
              Contracts
            </SectionTitle>
            {contracts.isPending && <LoadingBlock label="Loading your contracts…" rows={1} className="h-36" />}
            {contracts.isError && <ErrorState error={contracts.error} onRetry={() => contracts.refetch()} what="your contracts" />}
            {list && (
              <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                {list.map((contract) => (
                  <ContractCard key={contract.id} contract={contract} onEdit={openEdit} onDelete={setDeleting} />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <ContractForm open={formOpen} onClose={() => setFormOpen(false)} contract={editing} />

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this contract?"
        confirmLabel="Delete contract"
        busy={remove.isPending}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={closeDelete}
      >
        <p>
          <strong>{deleting?.name}</strong> and all of its loads, bids, and documents will be permanently deleted. This can't be undone.
        </p>
        <p>A contract with a load in transit can't be deleted until that load is delivered.</p>
      </ConfirmDialog>
    </Page>
  )
}
