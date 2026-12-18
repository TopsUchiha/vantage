'use client'

import { useEffect, useRef, useState } from 'react'
import type { Map as MapboxMap } from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { Maximize2, Minimize2, MapPin, Plus, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { buildPath, isValidCoordinates, mapConfig, type Coordinates } from '@/lib/map-config'

type Point = { lat: number; lng: number; label: string }
type Props = {
  current: Point | null
  origin: Point | null
  destination: Point | null
  locationText?: string | null
  query: string
}

const coords = (p: Point | null): Coordinates | null => {
  const c: Coordinates | null = p ? [p.lng, p.lat] : null
  return isValidCoordinates(c) ? c : null
}

function popupContent(title: string, line: string) {
  const el = document.createElement('div')
  el.style.padding = '10px 14px'
  const t = document.createElement('p')
  t.textContent = title
  t.style.cssText = 'margin:0;font-weight:800;font-size:13px;color:#0f2230'
  const l = document.createElement('p')
  l.textContent = line
  l.style.cssText = 'margin:2px 0 0;font-size:12px;color:#5b6472'
  el.append(t, l)
  return el
}

function dotMarker(fill: string) {
  const el = document.createElement('span')
  el.className = 'block h-3.5 w-3.5 rounded-full border-2 border-white shadow'
  el.style.background = fill
  return el
}

function currentMarker() {
  const el = document.createElement('span')
  el.className = 'relative flex h-5 w-5'
  const pulse = document.createElement('span')
  pulse.className = 'absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-gold/60'
  const dot = document.createElement('span')
  dot.className = 'relative h-5 w-5 rounded-full border-2 border-white bg-gold'
  el.append(pulse, dot)
  return el
}

// Interactive Mapbox globe: dark style, fog/atmosphere, great-circle route (travelled solid, remaining dashed),
// origin / current / destination markers with popups, zoom + compass controls.
function GlobeMap({
  current,
  origin,
  destination,
  expanded,
}: Pick<Props, 'current' | 'origin' | 'destination'> & { expanded: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapboxMap | null>(null)

  useEffect(() => {
    if (!ref.current) return
    let map: MapboxMap | undefined
    let cancelled = false

    const o = coords(origin)
    const c = coords(current)
    const d = coords(destination)
    const stops = [o, c, d].filter((p): p is Coordinates => p !== null)

    import('mapbox-gl').then(({ default: mapboxgl }) => {
      if (cancelled || !ref.current) return
      mapboxgl.accessToken = mapConfig.accessToken
      map = new mapboxgl.Map({
        container: ref.current,
        style: mapConfig.style,
        projection: 'globe',
        center: c ?? stops[0],
        zoom: 2,
        minZoom: mapConfig.minZoom,
        maxZoom: mapConfig.maxZoom,
        attributionControl: false,
      })
      mapRef.current = map
      map.addControl(new mapboxgl.NavigationControl(), 'top-right')
      map.addControl(new mapboxgl.AttributionControl({ compact: true }))

      map.on('style.load', () => {
        if (!map) return
        map.setFog(mapConfig.fog)

        const line = (id: string, path: Coordinates[], color: string, dashed: boolean) => {
          if (path.length < 2) return
          map!.addSource(id, {
            type: 'geojson',
            data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path } },
          })
          map!.addLayer({
            id,
            type: 'line',
            source: id,
            paint: { 'line-color': color, 'line-width': 3, ...(dashed ? { 'line-dasharray': [1.5, 1.5] } : {}) },
          })
        }
        // Travelled part (origin -> current) is solid; the rest (current -> destination) is dashed.
        const travelled = [o, c].filter((p): p is Coordinates => p !== null)
        const remaining = [c, d].filter((p): p is Coordinates => p !== null)
        line('route-remaining', buildPath(c ? remaining : [o, d].filter((p): p is Coordinates => p !== null)), mapConfig.colors.routeRemaining, true)
        line('route-done', buildPath(travelled), mapConfig.colors.route, false)

        const addMarker = (el: HTMLElement, p: Point | null, at: Coordinates | null, title: string) => {
          if (!p || !at) return
          new mapboxgl.Marker({ element: el })
            .setLngLat(at)
            .setPopup(new mapboxgl.Popup({ className: 'shipment-popup', offset: 14 }).setDOMContent(popupContent(title, p.label)))
            .addTo(map!)
        }
        addMarker(dotMarker(mapConfig.colors.origin), origin, o, 'Origin')
        addMarker(dotMarker(mapConfig.colors.destination), destination, d, 'Destination')
        addMarker(currentMarker(), current, c, 'Current location')

        if (stops.length > 1) {
          const bounds = new mapboxgl.LngLatBounds(stops[0], stops[0])
          stops.forEach((s) => bounds.extend(s))
          map.fitBounds(bounds, { padding: 70, maxZoom: 5, duration: 0 })
        } else {
          map.jumpTo({ center: stops[0], zoom: 4 })
        }
      })
    })

    return () => {
      cancelled = true
      mapRef.current = null
      map?.remove()
    }
  }, [current, origin, destination])

  useEffect(() => {
    const t = setTimeout(() => mapRef.current?.resize(), 150)
    return () => clearTimeout(t)
  }, [expanded])

  return <div ref={ref} className="size-full" role="img" aria-label="Interactive shipment globe" />
}

// Fallback (no Mapbox token): the regular Google Maps embed with our own zoom and satellite buttons
function EmbedMap({ query }: { query: string }) {
  const [satellite, setSatellite] = useState(false)
  const [zoom, setZoom] = useState(6)
  const src = `https://www.google.com/maps?q=${encodeURIComponent(query)}&t=${satellite ? 'h' : 'm'}&z=${zoom}&output=embed`
  const segment = (on: boolean) =>
    cn('h-10 px-4 text-sm font-semibold transition-colors', on ? 'bg-navy text-white' : 'bg-white text-navy hover:bg-paper')
  const round =
    'flex size-10 items-center justify-center bg-white text-navy transition-colors hover:bg-paper disabled:opacity-40'

  return (
    <>
      <iframe
        title="Shipment location"
        src={src}
        className="absolute inset-0 size-full border-0"
        referrerPolicy="no-referrer-when-downgrade"
        sandbox="allow-scripts allow-same-origin"
      />
      <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 overflow-hidden rounded-full border border-navy/15 shadow-md" role="group" aria-label="Map type">
        <button type="button" aria-pressed={!satellite} onClick={() => setSatellite(false)} className={segment(!satellite)}>
          Map
        </button>
        <button type="button" aria-pressed={satellite} onClick={() => setSatellite(true)} className={segment(satellite)}>
          Satellite
        </button>
      </div>
      <div className="absolute right-3 bottom-8 z-10 flex flex-col overflow-hidden rounded-xl border border-navy/15 shadow-md">
        <button type="button" aria-label="Zoom in" disabled={zoom >= 20} onClick={() => setZoom((z) => Math.min(z + 1, 20))} className={round}>
          <Plus className="size-5" />
        </button>
        <button type="button" aria-label="Zoom out" disabled={zoom <= 2} onClick={() => setZoom((z) => Math.max(z - 1, 2))} className={cn(round, 'border-t border-navy/10')}>
          <Minus className="size-5" />
        </button>
      </div>
    </>
  )
}

export default function ShipmentMap({ current, origin, destination, locationText, query }: Props) {
  const [expanded, setExpanded] = useState(false)
  const hasPoints = Boolean(coords(current) || coords(origin) || coords(destination))

  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setExpanded(false)
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [expanded])

  if (!hasPoints && !query) {
    return (
      <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-navy/15 bg-navy/[0.02] px-6 text-center">
        <MapPin className="size-6 text-navy/60" />
        <p className="text-base text-muted-foreground">No location has been added yet.</p>
      </div>
    )
  }

  const useMapbox = Boolean(mapConfig.accessToken) && hasPoints

  return (
    <div
      className={cn(
        'isolate overflow-hidden bg-navy',
        expanded ? 'fixed inset-0 z-[100]' : 'relative h-[22rem] rounded-xl border border-navy/10 sm:h-[28rem]',
      )}
    >
      {useMapbox ? (
        <GlobeMap current={current} origin={origin} destination={destination} expanded={expanded} />
      ) : (
        <EmbedMap query={query || locationText || ''} />
      )}

      <button
        type="button"
        aria-label={expanded ? 'Close full screen' : 'Open full screen'}
        onClick={() => setExpanded((v) => !v)}
        className={cn(
          'absolute z-10 flex size-10 items-center justify-center rounded-full border border-navy/15 bg-white text-navy shadow-md transition-colors hover:bg-paper',
          // Mapbox's zoom/compass controls sit top-right, so the full-screen button moves to the top-left on the globe.
          useMapbox ? 'top-3 left-3' : 'top-3 right-3',
        )}
        style={expanded ? { top: 'max(0.75rem, env(safe-area-inset-top))' } : undefined}
      >
        {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
      </button>
    </div>
  )
}
