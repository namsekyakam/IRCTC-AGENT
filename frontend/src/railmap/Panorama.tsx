import { useEffect, useState } from 'react'
import { type Adventure, adventures } from './core/rides'
import { landmarkPhotos, photos } from './core/photos'
import { Photograph } from './ui/Photos'

/** A still from one of our own 3D rides. Made by scripts/map-art.mjs. */
export const poster = (slug: Adventure['slug'], dark: boolean) =>
  '/map-art/' + slug + (dark ? '-night' : '') + '.webp'
export function Panorama({ kind, dark = false }: { kind: Adventure['kind']; dark?: boolean }) {
  const { slug } = adventures.find((v) => v.kind === kind)!
  return <img className="vista drift" src={poster(slug, dark)} alt="" draggable={false} decoding="async" />
}

/** The famous places on the way, one slowly drifting photo after another. */
export function Landmarks({ onShow }: { onShow?: (index: number) => void }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => {
      if (!document.hidden) setI((n) => (n + 1) % landmarkPhotos.length)
    }, 5200)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => onShow?.(i), [i])
  // Only the photo on screen, the one leaving and the next one are in the page.
  const n = landmarkPhotos.length
  return (
    <span className="vista landmarks">
      {landmarkPhotos.map((id, k) =>
        [0, 1, n - 1].includes((k - i + n) % n) ? (
          <span key={id} className={'slide' + (k === i ? ' on' : '')} title={photos[id].author + ' · ' + photos[id].license}>
            <Photograph id={id} alt="" />
          </span>
        ) : null,
      )}
    </span>
  )
}
