'use client'

import { useState, type FormEvent } from 'react'
import { CheckCircle2, Send, Star } from 'lucide-react'
import { cn } from '@/lib/utils'

const fieldClass =
  'w-full rounded-lg border border-navy/15 bg-white px-3.5 text-base text-navy outline-none transition-colors placeholder:text-muted-foreground focus:border-navy focus:ring-2 focus:ring-sky/50'

export function ReviewForm() {
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sending) return
    const data = new FormData(e.currentTarget)
    const name = String(data.get('name') ?? '').trim()
    const body = String(data.get('body') ?? '').trim()
    if (!name || body.length < 10 || rating < 1) {
      setError('Please add your name, a star rating and a review of at least 10 characters.')
      return
    }
    setError('')
    setSending(true)
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, rating, body, website: String(data.get('website') ?? '') }),
      })
      const out = await res.json().catch(() => ({}))
      if (res.ok && out.ok) setSent(true)
      else setError(out.error ?? 'Something went wrong. Please try again.')
    } catch {
      setError('Could not send your review. Check your connection and try again.')
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-center rounded-lg border border-border bg-white px-6 py-16 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="size-7" />
        </div>
        <h2 className="mt-5 text-xl font-semibold text-navy">Thank you for your review</h2>
        <p className="mt-2 max-w-sm text-base text-muted-foreground">Our team checks every review before it appears on the site.</p>
      </div>
    )
  }

  const shown = hover || rating
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-lg border border-border bg-white p-6 sm:p-10">
      <label className="flex flex-col gap-2 text-sm font-semibold text-navy">
        Name
        <input name="name" required maxLength={100} autoComplete="name" placeholder="Your name" className={cn(fieldClass, 'h-12')} />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-navy">Rating</legend>
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setRating(i)}
              onMouseEnter={() => setHover(i)}
              aria-label={`${i} star${i > 1 ? 's' : ''}`}
              aria-pressed={rating === i}
              className="rounded-sm p-1 outline-none focus-visible:ring-2 focus-visible:ring-sky-deep"
            >
              <Star className={cn('size-8 transition-colors', i <= shown ? 'fill-navy text-navy' : 'fill-transparent text-navy/25')} aria-hidden />
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-2 text-sm font-semibold text-navy">
        Your review
        <textarea name="body" required rows={5} minLength={10} maxLength={600} placeholder="Tell us about your experience…" className={cn(fieldClass, 'py-3')} />
      </label>
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Leave this field empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-600">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={sending}
        className="inline-flex h-12 items-center justify-center gap-2 self-start rounded-full bg-navy px-7 text-[15px] font-semibold text-white transition-colors hover:bg-navy-light disabled:opacity-70"
      >
        {sending ? 'Sending…' : 'Submit review'}
        <Send className="size-4" aria-hidden />
      </button>
    </form>
  )
}
