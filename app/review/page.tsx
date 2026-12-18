import type { Metadata } from 'next'
import { PageHero } from '@/components/page-hero'
import { ReviewForm } from '@/components/reviews/review-form'

export const metadata: Metadata = {
  title: 'Leave a Review',
  description: 'Tell us about your experience with Vantage Logistics.',
}

export default function ReviewPage() {
  return (
    <main>
      <PageHero
        eyebrow="Your feedback"
        title="Leave a review"
        description="We'd love to hear about your experience with Vantage Logistics."
        image="/images/photo/distribution-hub.jpg"
        imageAlt="Aerial view of a distribution hub with trucks at the loading bays"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Leave a Review' }]}
      />
      <section className="bg-paper py-16 sm:py-24">
        <div className="container-page mx-auto max-w-2xl">
          <ReviewForm />
        </div>
      </section>
    </main>
  )
}
