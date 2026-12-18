'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Star } from 'lucide-react'
import { BrandButton } from '@/components/brand-button'
import { SectionHeading } from '@/components/section-heading'
import { cn } from '@/lib/utils'

type Review = { id: string; name: string; rating: number; body: string }

function Stars({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn('size-5', i <= rating ? 'fill-navy text-navy' : 'fill-transparent text-navy/20')} aria-hidden />
      ))}
    </div>
  )
}

export function Testimonials() {
  const [items, setItems] = useState<Review[]>([])
  const [loaded, setLoaded] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  const [pages, setPages] = useState(1)

  // Reviews approved in the admin panel. The page itself stays static; this is one small cached request.
  useEffect(() => {
    let live = true
    fetch('/api/reviews')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (live && d && Array.isArray(d.reviews)) setItems(d.reviews)
      })
      .catch(() => {})
      .finally(() => live && setLoaded(true))
    return () => {
      live = false
    }
  }, [])

  const measure = useCallback(() => {
    const el = track.current
    if (!el) return
    const w = el.clientWidth || 1
    const total = Math.max(1, Math.ceil(el.scrollWidth / w - 0.05))
    const atEnd = el.scrollLeft + w >= el.scrollWidth - 2
    setPages(total)
    setPage(atEnd ? total - 1 : Math.min(total - 1, Math.round(el.scrollLeft / w)))
  }, [])

  useEffect(() => {
    measure()
    const el = track.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, items.length])

  const goTo = (p: number) => track.current?.scrollTo({ left: p * track.current.clientWidth })

  if (!loaded) return null

  const arrow =
    'grid size-11 place-items-center rounded-full border-2 border-navy text-navy transition-colors hover:bg-navy hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-navy'

  return (
    <section className="border-t border-border bg-paper py-20 sm:py-24" aria-label="Customer testimonials">
      <div className="container-page flex flex-col gap-12">
        <SectionHeading
          eyebrow="Testimonials"
          title="What our customers say"
          description="Feedback from people who have shipped with Vantage Logistics."
          align="center"
        />

        {items.length > 0 && (
          <div role="group" aria-roledescription="carousel" aria-label="Customer testimonials">
            <div
              ref={track}
              onScroll={measure}
              tabIndex={0}
              aria-label="Testimonials, scroll horizontally"
              className="-mx-2 flex snap-x snap-mandatory overflow-x-auto pb-6 outline-none motion-safe:scroll-smooth [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-sky-deep [&::-webkit-scrollbar]:hidden"
            >
              {items.map((t, i) => (
                <div key={t.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${items.length}`} className="w-full shrink-0 snap-start px-2 py-1 sm:w-1/2 lg:w-1/3">
                  <figure className="flex h-full flex-col gap-4 rounded-lg border border-border bg-white p-6">
                    <div className="flex items-center justify-between gap-3">
                      <Stars rating={t.rating} />
                      <span className="text-sm font-semibold text-navy">{t.rating}/5</span>
                    </div>
                    <blockquote className="flex-1 text-pretty leading-relaxed text-muted-foreground">“{t.body}”</blockquote>
                    <figcaption className="border-t border-border pt-4 text-sm font-semibold text-navy">{t.name}</figcaption>
                  </figure>
                </div>
              ))}
            </div>

            {pages > 1 && (
              <div className="flex items-center justify-center gap-4">
                <button type="button" onClick={() => goTo(page - 1)} disabled={page <= 0} aria-label="Previous testimonials" className={arrow}>
                  <ChevronLeft className="size-5" aria-hidden />
                </button>
                <div className="flex items-center">
                  {Array.from({ length: pages }, (_, p) => (
                    <button key={p} type="button" onClick={() => goTo(p)} aria-label={`Go to testimonials page ${p + 1} of ${pages}`} aria-current={p === page ? 'true' : undefined} className="grid size-6 place-items-center">
                      <span className={cn('block h-2.5 rounded-full transition-all', p === page ? 'w-6 bg-navy' : 'w-2.5 bg-navy/20 hover:bg-navy/40')} />
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => goTo(page + 1)} disabled={page >= pages - 1} aria-label="Next testimonials" className={arrow}>
                  <ChevronRight className="size-5" aria-hidden />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-lg border border-border bg-white px-6 py-10 text-center">
          <h3 className="text-2xl font-medium text-ink">{items.length ? 'Have you used our services?' : 'Be the first to leave a review'}</h3>
          <p className="text-muted-foreground">We&apos;d love to hear about your experience with Vantage Logistics.</p>
          <BrandButton href="/review" variant="navy" size="md" className="mt-2">Leave a review</BrandButton>
        </div>
      </div>
    </section>
  )
}
