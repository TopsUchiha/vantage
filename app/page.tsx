import { HeroSection } from '@/components/home/hero-section'
import { ServicesSection } from '@/components/home/services-section'
import { PetTransportSection } from '@/components/home/pet-transport-section'
import { GlobalReachSection } from '@/components/home/global-reach-section'
import { WhyChooseSection } from '@/components/home/why-choose-section'
import { Testimonials } from '@/components/home/testimonials'
import { CtaBanner } from '@/components/cta-banner'

export default function HomePage() {
  return (
    <main>
      <HeroSection />
      <GlobalReachSection />
      <ServicesSection />
      <PetTransportSection />
      <WhyChooseSection />
      <Testimonials />
      <CtaBanner />
    </main>
  )
}
