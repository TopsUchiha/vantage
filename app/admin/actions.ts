'use server'

import { randomInt } from 'crypto'
import { redirect } from 'next/navigation'
import bcrypt from 'bcryptjs'
import { q, isId } from '@/lib/db'
import { geocode } from '@/lib/geo'
import { STATUSES } from '@/lib/status'
import { createSession, destroySession, requireAdmin } from '@/lib/auth'
import { ADMIN_BASE } from '@/lib/admin-path'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const opt = (f: FormData, k: string) => s(f, k) || null

const attempts = new Map<string, { n: number; t: number }>()
function tooMany(key: string) {
  const now = Date.now()
  const a = attempts.get(key)
  if (!a || now - a.t > 15 * 60_000) {
    attempts.set(key, { n: 1, t: now })
    return false
  }
  return ++a.n > 5
}

export async function setupAdmin(f: FormData) {
  const [{ c }] = await q('select count(*)::int c from admin_users')
  const key = process.env.ADMIN_SETUP_KEY
  if (c > 0 || !key || s(f, 'key') !== key || s(f, 'password').length < 10)
    redirect(ADMIN_BASE + '/login?error=setup')
  const [u] = await q('insert into admin_users(email, password_hash) values ($1,$2) returning id', [
    s(f, 'email').toLowerCase(),
    await bcrypt.hash(s(f, 'password'), 12),
  ])
  await createSession(u.id)
  redirect(ADMIN_BASE)
}

export async function login(f: FormData) {
  const email = s(f, 'email').toLowerCase()
  if (tooMany(email)) redirect(ADMIN_BASE + '/login?error=locked')
  const [u] = await q('select id, password_hash from admin_users where email=$1', [email])
  if (!u || !(await bcrypt.compare(s(f, 'password'), u.password_hash)))
    redirect(ADMIN_BASE + '/login?error=login')
  await createSession(u.id)
  redirect(ADMIN_BASE)
}

export async function logout() {
  await destroySession()
  redirect(ADMIN_BASE + '/login')
}

async function newTracking() {
  for (;;) {
    const n = `VGL-${randomInt(1000000, 10000000)}`
    if (!(await q('select 1 from shipments where tracking_number=$1', [n])).length) return n
  }
}

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
async function newCarrierRef() {
  for (;;) {
    const n = 'CR-' + Array.from({ length: 8 }, () => CODE[randomInt(CODE.length)]).join('')
    if (!(await q('select 1 from shipments where carrier_ref=$1', [n])).length) return n
  }
}
const cap = (v: string | null, n: number) => (v ? v.slice(0, n) : null)

function parsePackages(f: FormData) {
  const count = Math.min(10, Math.max(3, Number(s(f, 'pkgCount')) || 3))
  return Array.from({ length: count }, (_, i) => i)
    .map((i) => {
      const g = (k: string) => s(f, `pkg${k}${i}`)
      return { qty: g('Qty'), type: g('Type'), description: g('Desc'), length: g('L'), width: g('W'), height: g('H'), weight: g('Kg') }
    })
    .filter((p) => p.qty || p.type || p.description || p.length || p.width || p.height || p.weight)
}

export async function createShipment(f: FormData) {
  await requireAdmin()
  if (['senderName', 'receiverName', 'origin', 'destination', 'method'].some((k) => !s(f, k)))
    redirect(ADMIN_BASE + '?error=missing')
  const [o, d] = await Promise.all([geocode(s(f, 'origin')), geocode(s(f, 'destination'))])
  const [row] = await q(
    `insert into shipments (tracking_number, method, weight, description, eta,
      sender_name, sender_phone, sender_email, sender_address,
      receiver_name, receiver_phone, receiver_email, receiver_address,
      origin, origin_lat, origin_lng, destination, dest_lat, dest_lng,
      current_location, current_lat, current_lng, packages,
      product, quantity, total_freight, comment, carrier_ref)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$14,$15,$16,$20,$21,$22,$23,$24,$25)
     returning id`,
    [
      await newTracking(), s(f, 'method'), opt(f, 'weight'), opt(f, 'description'), opt(f, 'eta'),
      s(f, 'senderName'), opt(f, 'senderPhone'), opt(f, 'senderEmail'), opt(f, 'senderAddress'),
      s(f, 'receiverName'), opt(f, 'receiverPhone'), opt(f, 'receiverEmail'), opt(f, 'receiverAddress'),
      s(f, 'origin'), o?.lat ?? null, o?.lng ?? null,
      s(f, 'destination'), d?.lat ?? null, d?.lng ?? null,
      JSON.stringify(parsePackages(f)),
      cap(opt(f, 'product'), 200), cap(opt(f, 'quantity'), 100), cap(opt(f, 'totalFreight'), 100), cap(opt(f, 'comment'), 500),
      await newCarrierRef(),
    ],
  )
  await q(
    `insert into shipment_events(shipment_id, status, location, description) values ($1,'PENDING',$2,'Shipment created')`,
    [row.id, s(f, 'origin')],
  )
  redirect(`${ADMIN_BASE}/shipments/${row.id}`)
}

export async function updateShipment(f: FormData) {
  await requireAdmin()
  const id = s(f, 'id')
  if (!isId(id)) redirect(ADMIN_BASE)
  const back = `${ADMIN_BASE}/shipments/${id}`
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
  const senderEmail = s(f, 'senderEmail').toLowerCase()
  const receiverEmail = s(f, 'receiverEmail').toLowerCase()
  if ((senderEmail && !email.test(senderEmail)) || (receiverEmail && !email.test(receiverEmail))) redirect(`${back}?error=email`)
  if (!s(f, 'senderName') || !s(f, 'receiverName') || !s(f, 'method')) redirect(`${back}?error=missing`)
  await q(
    `update shipments set method=$2, weight=$3, description=$4,
       sender_name=$5, sender_phone=$6, sender_email=$7, sender_address=$8,
       receiver_name=$9, receiver_phone=$10, receiver_email=$11, receiver_address=$12,
       product=$13, quantity=$14, total_freight=$15, comment=$16, packages=$17::jsonb, updated_at=now() where id=$1`,
    [
      id, cap(s(f, 'method'), 60), cap(opt(f, 'weight'), 60), cap(opt(f, 'description'), 500),
      cap(s(f, 'senderName'), 120), cap(opt(f, 'senderPhone'), 50), senderEmail || null, cap(opt(f, 'senderAddress'), 250),
      cap(s(f, 'receiverName'), 120), cap(opt(f, 'receiverPhone'), 50), receiverEmail || null, cap(opt(f, 'receiverAddress'), 250),
      cap(opt(f, 'product'), 200), cap(opt(f, 'quantity'), 100), cap(opt(f, 'totalFreight'), 100), cap(opt(f, 'comment'), 500),
      JSON.stringify(parsePackages(f)),
    ],
  )
  redirect(`${back}?saved=1`)
}

/** Set, change or clear the estimated delivery date. */
export async function updateEta(f: FormData) {
  await requireAdmin()
  const id = s(f, 'id')
  if (!isId(id)) redirect(ADMIN_BASE)
  const clear = s(f, 'clear') === '1'
  const eta = clear ? null : s(f, 'eta')
  if (!clear && !/^\d{4}-\d{2}-\d{2}$/.test(eta ?? '')) redirect(`${ADMIN_BASE}/shipments/${id}?error=eta`)
  await q('update shipments set eta=$2, updated_at=now() where id=$1', [id, eta])
  redirect(`${ADMIN_BASE}/shipments/${id}?saved=1`)
}

export async function addEvent(f: FormData) {
  await requireAdmin()
  const id = s(f, 'id'), status = s(f, 'status'), typed = cap(s(f, 'location'), 150) ?? ''
  if (!isId(id)) redirect(ADMIN_BASE)
  const back = `${ADMIN_BASE}/shipments/${id}`
  if (!STATUSES.includes(status)) redirect(`${back}?error=invalid`)
  const [sh] = await q(
    'select current_location, current_lat, current_lng, destination, dest_lat, dest_lng from shipments where id=$1',
    [id],
  )
  if (!sh) redirect(ADMIN_BASE)

  let loc = { name: sh.current_location as string | null, lat: sh.current_lat as number | null, lng: sh.current_lng as number | null }
  if (status === 'DELIVERED') {
    // Delivered: the shipment is at its destination
    loc = { name: sh.destination, lat: sh.dest_lat, lng: sh.dest_lng }
  } else if (typed && typed !== sh.current_location) {
    // A new place was typed: put it on the map, or refuse so the pin never silently disappears
    const g = await geocode(typed)
    if (!g) redirect(`${back}?error=location`)
    loc = { name: typed, lat: g.lat, lng: g.lng }
  } else if (!typed && !loc.name) {
    redirect(`${back}?error=invalid`)
  }
  await q(
    `update shipments set status=$2, current_location=$3, current_lat=$4, current_lng=$5, updated_at=now() where id=$1`,
    [id, status, loc.name, loc.lat, loc.lng],
  )
  await q(`insert into shipment_events(shipment_id, status, location, description) values ($1,$2,$3,$4)`, [
    id, status, loc.name, cap(opt(f, 'description'), 300),
  ])
  redirect(`${back}?saved=1`)
}

export async function deleteShipment(f: FormData) {
  await requireAdmin()
  if (isId(s(f, 'id'))) await q('delete from shipments where id=$1', [s(f, 'id')])
  redirect(ADMIN_BASE)
}

export async function setMessageStatus(f: FormData) {
  await requireAdmin()
  if (isId(s(f, 'id')) && ['NEW', 'READ', 'REPLIED', 'ARCHIVED'].includes(s(f, 'status')))
    await q('update contact_messages set status=$2 where id=$1', [s(f, 'id'), s(f, 'status')])
  redirect(ADMIN_BASE + '/messages')
}

export async function deleteMessage(f: FormData) {
  await requireAdmin()
  if (isId(s(f, 'id'))) await q('delete from contact_messages where id=$1', [s(f, 'id')])
  redirect(ADMIN_BASE + '/messages')
}

export async function setReviewStatus(f: FormData) {
  await requireAdmin()
  if (isId(s(f, 'id')) && ['APPROVED', 'REJECTED', 'PENDING'].includes(s(f, 'status')))
    await q('update reviews set status=$2 where id=$1', [s(f, 'id'), s(f, 'status')])
  redirect(ADMIN_BASE + '/reviews')
}

export async function deleteReview(f: FormData) {
  await requireAdmin()
  if (isId(s(f, 'id'))) await q('delete from reviews where id=$1', [s(f, 'id')])
  redirect(ADMIN_BASE + '/reviews')
}
