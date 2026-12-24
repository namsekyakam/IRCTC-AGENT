import { useEffect, useState } from 'react'
import { Camera, Check, Copy, Download, Mail, Share } from 'lucide-react'
import { poster } from '../Panorama'
import { name } from '../core/catalog'
import { useApp } from './controller'

export function SharePanel() {
  const a = useApp(),
    home = a.menu === 'invite'
  const scene = home ? undefined : a.adventure,
    station = home ? undefined : a.station,
    t = home ? undefined : a.selected?.train,
    day = a.selected?.day ?? a.day
  // Keep a single URL for the frame, its QR code and all share actions.
  const [href] = useState(() => (home ? a.mapLink.href : a.shareLink.href))
  const title =
    (scene?.title ?? (station ? name(station) : t ? t.num + ' · ' + t.name : 'India by rail')) +
    ' · Safarnama'
  const dark = a.dark
  const [card, setCard] = useState<{ file: File; url: string }>()
  const [shot, take] = useState<HTMLCanvasElement>()
  const [print, selectPrint] = useState(false)
  useEffect(() => {
    if (!a.three || home) return
    try {
      take(a.takePicture.current?.())
    } catch {
      /* The illustrated postcard remains available if capture is unavailable. */
    }
  }, [])
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const native = typeof navigator.share === 'function'
  const shareCard = card && native && navigator.canShare?.({ files: [card.file] })
  useEffect(() => {
    let active = true,
      src: string | undefined
    setCard(undefined)
    setFailed(false)
    const url = new URL(href)
    const publicLink = window.location.origin + '/' + url.search
    import('./postcard')
      .then(({ postcard, ridePrint }) => {
        if (!active) return
        const info = { scene, station, train: t, day, dark, href: publicLink }
        if (print && shot) return ridePrint(info, shot)
        return postcard(info, poster(scene?.slug ?? 'chenab', dark))
      })
      .then((blob) => {
        if (!active || !blob) return
        const file = new File(
          [blob],
          'Safarnama-' +
            (scene?.slug ?? station ?? t?.num ?? 'India') +
            (print ? '-view' : '') +
            '.png',
          { type: 'image/png' },
        )
        src = URL.createObjectURL(blob)
        setCard({ file, url: src })
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [scene, station, t, day, dark, href, print])
  async function copy() {
    try {
      await navigator.clipboard.writeText(href)
      setCopied(true)
    } catch {
      setManual(true)
    }
  }
  async function share(image = false) {
    try {
      if (image && card) await navigator.share({ files: [card.file], title })
      else await navigator.share({ title, url: href })
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setManual(true)
    }
  }
  return (
    <section className="sharing">
      {shot && (
        <div className="segmented full choose-share">
          <button
            aria-pressed={!print}
            className={!print ? 'chosen' : ''}
            onClick={() => selectPrint(false)}
          >
            <Mail size={15} />
            Postcard
          </button>
          <button
            aria-pressed={print}
            className={print ? 'chosen' : ''}
            onClick={() => selectPrint(true)}
          >
            <Camera size={15} />
            My view
          </button>
        </div>
      )}
      {!failed && (
        <div
          className={'card-preview' + (print ? ' ride-print' : '')}
          style={print && shot ? { aspectRatio: shot.width + '/' + shot.height } : undefined}
        >
          {card ? (
            <img
              src={card.url}
              alt={
                title +
                (print ? ' · 3D view' : ' · Illustrated postcard with a QR code for this map')
              }
            />
          ) : (
            <span role="status" aria-label="Preparing postcard" className="load-dot" />
          )}
        </div>
      )}
      <div className="send-row">
        {native && (
          <button className="primary" onClick={() => void share()}>
            <Share size={16} />
            Share link
          </button>
        )}
        <button className={native ? 'secondary' : 'primary'} onClick={copy}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? 'Link copied' : 'Copy link'}
        </button>
        {!native && card && (
          <a href={card.url} download={card.file.name} className="secondary">
            <Download size={16} />
            {print ? 'Save view' : 'Save card'}
          </a>
        )}
      </div>
      {manual && (
        <input
          aria-label="Map link"
          className="url-box"
          readOnly
          autoFocus
          value={href}
          onFocus={(e) => e.target.select()}
        />
      )}
      {native && card && (
        <div className="send-row">
          {shareCard && (
            <button className="secondary" onClick={() => void share(true)}>
              <Share size={16} />
              {print ? 'Share view' : 'Share card'}
            </button>
          )}
          <a href={card.url} download={card.file.name} className="secondary">
            <Download size={16} />
            {print ? 'Save view' : 'Save card'}
          </a>
        </div>
      )}
      {card && !print && (
        <p className="note">
          Scan the card to{' '}
          {home
            ? 'explore India’s railways'
            : scene
              ? 'open this 3D ride'
              : station
                ? 'see the station board'
                : 'follow this train'}
          .
        </p>
      )}
      {failed && <p className="note">The image couldn’t load. You can still share the map link.</p>}
    </section>
  )
}
