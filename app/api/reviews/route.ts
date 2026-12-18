import { NextResponse } from 'next/server'
import { q } from '@/lib/db'

const json = (body: unknown, status = 200, cache = 'no-store') =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': cache } })

const hits = new Map<string, { n: number; t: number }>()

/** Approved reviews only. Cached briefly so the homepage doesn't hit the database on every visit. */
export async function GET() {
  try {
    const rows = await q(
      "select id, name, rating, body from reviews where status = 'APPROVED' order by created_at desc limit 24",
    )
    return json({ reviews: rows }, 200, 'public, s-maxage=60, stale-while-revalidate=300')
  } catch {
    return json({ reviews: [] })
  }
}

/** New reviews are saved as PENDING. Nothing is shown until an admin approves it. */
export async function POST(req: Request) {
  // Only accept submissions sent from our own site
  const origin = req.headers.get('origin')
  if (origin && new URL(origin).host !== req.headers.get('host')) return json({ ok: false }, 403)

  const b = await req.json().catch(() => null)
  const str = (k: string, max: number) => String(b?.[k] ?? '').trim().slice(0, max)
  if (str('website', 100)) return json({ ok: true }) // honeypot: pretend it worked

  const name = str('name', 100)
  const body = str('body', 600)
  const rating = typeof b?.rating === 'number' && Number.isInteger(b.rating) ? b.rating : 0
  if (!name || body.length < 10 || rating < 1 || rating > 5)
    return json({ ok: false, error: 'Please add your name, a star rating and a review of at least 10 characters.' }, 400)

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown'
  const now = Date.now()
  const h = hits.get(ip)
  if (!h || now - h.t > 60 * 60_000) hits.set(ip, { n: 1, t: now })
  else if (++h.n > 3) return json({ ok: false, error: 'Too many reviews from this connection. Please try again later.' }, 429)

  try {
    await q('insert into reviews(name, rating, body) values ($1,$2,$3)', [name, rating, body])
    return json({ ok: true })
  } catch {
    return json({ ok: false, error: 'Something went wrong. Please try again.' }, 503)
  }
}
