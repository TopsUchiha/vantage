import Link from 'next/link'
import { notFound } from 'next/navigation'
import { q, isId } from '@/lib/db'
import { ADMIN_BASE } from '@/lib/admin-path'
import { ui, StatusBadge } from '@/components/admin/ui'
import { ShipmentMap } from '@/components/shipment-map-loader'
import { shipmentMapProps } from '@/lib/points'
import { cn } from '@/lib/utils'
import { STATUSES, STATUS_LABELS, fmt, fmtDate, shippingMode } from '@/lib/status'
import { ConfirmButton } from '@/components/admin/confirm-button'
import { addEvent, deleteShipment, updateEta, updateShipment } from '../../../actions'

function Field({ name, label, value, type = 'text', required }: { name: string; label: string; value?: string | null; type?: string; required?: boolean }) {
  return (
    <label className={ui.label}>
      {label}
      <input name={name} type={type} required={required} defaultValue={value ?? ''} className={`${ui.input} mt-1.5 normal-case`} />
    </label>
  )
}

export default async function ShipmentAdmin({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string; saved?: string }>
}) {
  const { id } = await params
  const { error, saved } = await searchParams
  const ERRORS: Record<string, string> = {
    email: 'That email address does not look right.',
    missing: 'Sender name, receiver name and shipping method are required.',
    eta: 'Choose a valid date for the estimated delivery.',
    invalid: 'Status and location are required.',
    location: "We couldn't find that place on the map. Try a city and country, e.g. Dubai, UAE.",
  }
  if (!isId(id)) notFound()
  const [[s], events] = await Promise.all([
    q('select * from shipments where id=$1', [id]),
    q('select * from shipment_events where shipment_id=$1 order by created_at desc', [id]),
  ])
  if (!s) notFound()
  type Pkg = { qty?: string; type?: string; description?: string; length?: string; width?: string; height?: string; weight?: string }
  const pkgs: Pkg[] = s.packages ?? []
  const pkgRows = Math.min(10, Math.max(3, pkgs.length + 1))
  const METHODS = ['Air Freight', 'Ocean Freight', 'Road / Domestic']
  const methods = METHODS.includes(s.method) ? METHODS : [s.method, ...METHODS]

  const rows: [string, string | null, boolean?][] = [
    ['Method', s.method],
    ['Shipping mode', shippingMode(s.method)],
    ['Carrier reference no.', s.carrier_ref],
    ['Product', s.product],
    ['Quantity', s.quantity],
    ['Weight', s.weight],
    ['Total freight', s.total_freight],
    ['Route', `${s.origin} → ${s.destination}`],
    ['Current location', s.current_location],
    ['ETA', s.eta],
    ['Sender', [s.sender_name, s.sender_phone, s.sender_email, s.sender_address].filter(Boolean).join(' · '), true],
    ['Receiver', [s.receiver_name, s.receiver_phone, s.receiver_email, s.receiver_address].filter(Boolean).join(' · '), true],
    ['Description', s.description, true],
    ['Comment', s.comment, true],
  ]

  return (
    <div className="space-y-8">
      <Link href={ADMIN_BASE} className={ui.chip}>← All shipments</Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">{s.tracking_number}</h1>
          <StatusBadge status={s.status} />
        </div>
        <Link href={`${ADMIN_BASE}/shipments/${s.id}/receipt`} className={ui.secondary}>Print receipt</Link>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-base text-red-300">{ERRORS[error] ?? 'Something went wrong.'}</p>}
      {saved && <p role="status" className="rounded-xl border border-gold/30 bg-gold/10 p-3 text-base text-gold">Saved.</p>}

      <dl className={`${ui.card} grid gap-x-8 gap-y-5 sm:grid-cols-2`}>
        {rows.map(([k, v, wide]) => (
          <div key={k} className={wide ? 'sm:col-span-2' : ''}>
            <dt className={ui.label}>{k}</dt>
            <dd className="mt-1 text-base font-medium">{v || '—'}</dd>
          </div>
        ))}
      </dl>

      <div className={ui.card}>
        <h2 className={`${ui.h2} mb-4`}>Location</h2>
        <ShipmentMap {...shipmentMapProps(s)} />
      </div>

      <form action={addEvent} className={`${ui.card} space-y-4`}>
        <input type="hidden" name="id" value={s.id} />
        <h2 className={ui.h2}>Update status / location</h2>
        <p className="text-[15px] text-white/60">Type where the shipment is now and it is placed on the map automatically. Use a city and country, e.g. &quot;Dubai, UAE&quot;. Choosing Delivered moves it to the destination.</p>
        <select name="status" defaultValue={s.status} className={ui.input}>
          {STATUSES.map((k) => <option key={k} value={k}>{STATUS_LABELS[k]}</option>)}
        </select>
        <input name="location" defaultValue={s.current_location ?? ''} placeholder="Current location (City, Country)" className={ui.input} />
        <input name="description" placeholder="Note (shown to customer)" className={ui.input} />
        <button className={`${ui.primary} w-full`}>Save update</button>
      </form>

      <section className={ui.card}>
        <h2 className={ui.h2}>Estimated delivery</h2>
        <form action={updateEta} className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={s.id} />
          <label className={`${ui.label} min-w-[220px]`}>
            Date
            <input name="eta" type="date" defaultValue={s.eta ?? ''} className={`${ui.input} mt-1.5 normal-case`} />
          </label>
          <button className={ui.primary}>Save</button>
          <button name="clear" value="1" formNoValidate className={ui.secondary}>Clear</button>
        </form>
        <p className="mt-3 text-[15px] text-white/60">
          Customers see this date{s.eta ? <>: <strong className="text-white">{fmtDate(s.eta)}</strong></> : '. Nothing is shown until you set one.'}
        </p>
      </section>

      <form action={updateShipment} className={`${ui.card} space-y-4`}>
        <input type="hidden" name="id" value={s.id} />
        <input type="hidden" name="pkgCount" value={pkgRows} />
        <h2 className={ui.h2}>Edit shipment details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={ui.label}>Shipping method *
            <select name="method" required defaultValue={s.method} className={`${ui.input} mt-1.5 normal-case`}>
              {methods.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <Field name="weight" label="Weight" value={s.weight} />
          <Field name="product" label="Product" value={s.product} />
          <Field name="quantity" label="Quantity" value={s.quantity} />
          <Field name="totalFreight" label="Total freight" value={s.total_freight} />
          <Field name="description" label="Description" value={s.description} />
        </div>
        <h3 className={`${ui.label} pt-2`}>Sender</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="senderName" label="Name *" value={s.sender_name} required />
          <Field name="senderPhone" label="Phone" value={s.sender_phone} />
          <Field name="senderEmail" label="Email" value={s.sender_email} type="email" />
          <Field name="senderAddress" label="Address" value={s.sender_address} />
        </div>
        <h3 className={`${ui.label} pt-2`}>Receiver</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="receiverName" label="Name *" value={s.receiver_name} required />
          <Field name="receiverPhone" label="Phone" value={s.receiver_phone} />
          <Field name="receiverEmail" label="Email" value={s.receiver_email} type="email" />
          <Field name="receiverAddress" label="Address" value={s.receiver_address} />
        </div>
        <h3 className={`${ui.label} pt-2`}>Packages</h3>
        {Array.from({ length: pkgRows }, (_, i) => (
          <div key={i} className="grid grid-cols-3 gap-3 sm:grid-cols-7">
            <input name={`pkgQty${i}`} defaultValue={pkgs[i]?.qty ?? ''} placeholder="Qty" className={ui.input} />
            <input name={`pkgType${i}`} defaultValue={pkgs[i]?.type ?? ''} placeholder="Piece type" className={ui.input} />
            <input name={`pkgDesc${i}`} defaultValue={pkgs[i]?.description ?? ''} placeholder="Description" className={ui.input} />
            <input name={`pkgL${i}`} defaultValue={pkgs[i]?.length ?? ''} placeholder="L (cm)" className={ui.input} />
            <input name={`pkgW${i}`} defaultValue={pkgs[i]?.width ?? ''} placeholder="W (cm)" className={ui.input} />
            <input name={`pkgH${i}`} defaultValue={pkgs[i]?.height ?? ''} placeholder="H (cm)" className={ui.input} />
            <input name={`pkgKg${i}`} defaultValue={pkgs[i]?.weight ?? ''} placeholder="Weight (kg)" className={ui.input} />
          </div>
        ))}
        <label className={ui.label}>Comment (shown to the customer)
          <textarea name="comment" rows={3} defaultValue={s.comment ?? ''} className={cn(ui.input, 'mt-1.5 h-auto min-h-24 py-3 normal-case')} />
        </label>
        <button className={`${ui.primary} w-full`}>Save details</button>
      </form>

      <section className={ui.card}>
        <h2 className={`${ui.h2} mb-5`}>History</h2>
        <ol className="relative space-y-6 border-l border-white/15 pl-6">
          {events.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute top-1.5 -left-[31px] size-3 rounded-full bg-gold ring-4 ring-navy-dark" aria-hidden />
              <p className="text-sm text-white/55">{fmt(e.created_at)}</p>
              <p className="mt-0.5 text-base font-medium">{STATUS_LABELS[e.status]} · {e.location}</p>
              {e.description && <p className="mt-1 text-base text-white/65">{e.description}</p>}
            </li>
          ))}
        </ol>
      </section>

      <form action={deleteShipment} className="flex justify-end">
        <input type="hidden" name="id" value={s.id} />
        <ConfirmButton label="Delete this shipment" message="Delete this shipment and its history? This cannot be undone." />
      </form>
    </div>
  )
}
