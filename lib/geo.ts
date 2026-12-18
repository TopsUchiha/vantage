import { siteConfig } from './site'

/** Looks a place up on OpenStreetMap Nominatim. Returns null when it can't be found. */
export async function geocode(place: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const base = process.env.NOMINATIM_URL ?? 'https://nominatim.openstreetmap.org'
    const res = await fetch(`${base}/search?format=json&limit=1&q=${encodeURIComponent(place)}`, {
      headers: { 'User-Agent': `VantageLogistics/1.0 (${siteConfig.email})` },
      signal: AbortSignal.timeout(5000),
    })
    const [hit] = await res.json()
    return hit ? { lat: parseFloat(hit.lat), lng: parseFloat(hit.lon) } : null
  } catch {
    return null
  }
}
