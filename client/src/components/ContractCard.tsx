import { Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate } from '../lib/format'
import type { Contract } from '../lib/types'
import { OverdueTag } from './Badges'
import { Menu } from './Menu'
import { ProgressBar } from './ProgressBar'

interface ContractCardProps {
  contract: Contract
  onEdit: (contract: Contract) => void
  onDelete: (contract: Contract) => void
}

/** One contract on the overview: name, customer, load count and progress. Owners get Edit and Delete in the menu. */
export function ContractCard({ contract, onEdit, onDelete }: ContractCardProps) {
  const { stats } = contract

  return (
    <article className="card relative flex flex-col p-5 transition-[border-color,transform] duration-150 focus-within:ring-2 focus-within:ring-accent hover:border-line-strong">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-ink">
            {/* The title link stretches over the whole card, so the card is one big click target. */}
            <Link to={`/contracts/${contract.id}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
              {contract.name}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-[13px] text-ink-2">{contract.customer}</p>
        </div>
        {contract.isOwner && (
          <div className="relative z-10 -mr-2 -mt-1.5">
            <Menu
              label={`Actions for ${contract.name}`}
              items={[
                { label: 'Edit contract', icon: Pencil, onSelect: () => onEdit(contract) },
                { label: 'Delete contract', icon: Trash2, danger: true, onSelect: () => onDelete(contract) },
              ]}
            />
          </div>
        )}
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="text-ink-2">
            <span className="font-semibold tabular-nums text-ink">{stats.completed}</span> of {stats.total} delivered
          </span>
          <span className="font-semibold tabular-nums text-ink">{stats.completionPercent}%</span>
        </div>
        <ProgressBar value={stats.completionPercent} label={`${contract.name} completion`} tone="good" className="mt-2" />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-ink-3">
        {stats.overdue > 0 && <OverdueTag />}
        <span>
          {stats.inProgress} in progress · {formatDate(contract.startDate)} – {formatDate(contract.endDate)}
        </span>
        <span className="w-full">
          {contract.isOwner ? 'You own this' : `Shipper: ${contract.ownerName}`} · {contract.memberCount} dispatcher{contract.memberCount === 1 ? '' : 's'}
        </span>
      </div>
    </article>
  )
}
