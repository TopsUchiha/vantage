import { Star } from 'lucide-react'
import { q } from '@/lib/db'
import { fmt } from '@/lib/status'
import { ui, StatusBadge } from '@/components/admin/ui'
import { ConfirmButton } from '@/components/admin/confirm-button'
import { cn } from '@/lib/utils'
import { setReviewStatus, deleteReview } from '../../actions'

export default async function Reviews() {
  const rows = await q(
    "select id, name, rating, body, status, created_at from reviews order by (status = 'PENDING') desc, created_at desc limit 100",
  )
  const act = (id: string, status: string, label: string, cls: string) => (
    <form action={setReviewStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button className={cls}>{label}</button>
    </form>
  )
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Customer reviews</h1>
      <p className="text-[15px] text-white/60">Reviews sent from the website wait here. Only approved reviews appear on the homepage.</p>
      {rows.length === 0 && <p className="text-white/60">No reviews yet.</p>}
      {rows.map((r) => (
        <article key={r.id} className={cn(ui.card, 'space-y-3')}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-3 text-base font-semibold">
                {r.name}
                <StatusBadge status={r.status} label={r.status.charAt(0) + r.status.slice(1).toLowerCase()} />
              </p>
              <div className="mt-1.5 flex gap-0.5" role="img" aria-label={`${r.rating} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star key={i} className={cn('size-4', i <= r.rating ? 'fill-gold text-gold' : 'fill-transparent text-white/25')} aria-hidden />
                ))}
              </div>
              <p className="mt-1 text-sm text-white/55">{fmt(r.created_at)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {r.status !== 'APPROVED' && act(r.id, 'APPROVED', 'Approve', ui.primary)}
              {r.status !== 'REJECTED' && act(r.id, 'REJECTED', 'Reject', ui.secondary)}
              <form action={deleteReview}>
                <input type="hidden" name="id" value={r.id} />
                <ConfirmButton label="Delete" message="Delete this review?" />
              </form>
            </div>
          </div>
          <p className="break-words whitespace-pre-wrap text-base text-white/85">{r.body}</p>
        </article>
      ))}
    </div>
  )
}
