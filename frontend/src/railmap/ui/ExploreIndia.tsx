import { useState, useRef } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Expand,
} from 'lucide-react'
import { Cover, PhotoArchive } from './Photos'
import { landmarks as tracksideSites, exampleTrains } from '../core/places'
import { frames, landmarkPhotos, placeAlbum } from '../core/photos'
import { adventures } from '../core/rides'
import { Landmarks, Panorama } from '../Panorama'
import { numbered } from '../core/catalog'
import { useApp } from './controller'
import { Back, Heading } from './common'

export function RidePreview({ index, onChoose }: { index: number; onChoose?: () => void }) {
  const a = useApp()
  const v = adventures[index]
  return (
    <button
      className="ride-preview"
      aria-label={'Ride ' + v.title + ' in 3D'}
      onClick={onChoose || (() => a.ride(v))}
      disabled={!a.hasRails(v.num) || !numbered.has(v.num)}
    >
      <Panorama kind={v.kind} dark={a.dark} />
      <span className="ride-label">
        <strong>{v.title}</strong>
        <span>{v.place}</span>
      </span>
      <span className="play-poster">
        <Play fill="currentColor" size={12} /> Ride 3D
      </span>
    </button>
  )
}
const landmarks = [
  ['Gateway of India', 'Mumbai', 'CSMT'],
  ['Qutub Minar', 'Delhi', 'NDLS'],
  ['Taj Mahal', 'Agra', 'AGC'],
  ['Sanchi Stupa', 'Sanchi', 'SCI'],
  ['Mysore Palace', 'Mysuru', 'MYS'],
  ['Howrah Bridge', 'Kolkata', 'HWH'],
  ['Tawang Monastery', 'By road from Bhalukpong', 'BHNG'],
] as const

const fromTheTrain = [
  ['howrah-bridge', 'Howrah'],
  ['ghanta-ghar', 'Ludhiana'],
  ['palace', 'Bengaluru'],
  ['alleppey', 'Alappuzha'],
  ['humayun', 'New Delhi'],
  ['gurdwara', 'Ludhiana'],
] as const

export function WindowSeats() {
  const a = useApp()
  return (
    <section className="window-examples">
      <Heading title="Window seats" />
      <p className="lead">
        Tap a photo to see the real place, or choose a train to ride past it in 3D.
      </p>
      <div className="rows places">
        {fromTheTrain.map(([id, city]) => {
          const place = tracksideSites.find((p) => p.id === id)!
          const train = exampleTrains[id]
          return !numbered.has(train) ? null : (
            <div key={id} className="landmark-entry">
              <Cover small frames={placeAlbum(id)} />
              <button
                type="button"
                className="station-row"
                onClick={() => a.visit(id)}
                aria-label={'Ride past ' + place.title + ' on train ' + train}
              >
                <span className="body">
                  <strong>{place.title}</strong>
                  <span>
                    {city} · {train}
                  </span>
                </span>
                <Play size={16} className="blue" fill="currentColor" />
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function India() {
  const a = useApp()
  const [shown, setShown] = useState(0)
  return (
    <>
      <Back label="Explore" />
      <button
        className="ride-preview mural picture-open"
        aria-label={'View photos · ' + landmarks[shown][0]}
        onClick={() => a.openPhotos(frames('India by rail', landmarkPhotos), shown)}
      >
        <Landmarks onShow={setShown} />
        <span className="ride-label">
          <strong>{landmarks[shown][0]}</strong>
          <span>{landmarks[shown][1]}</span>
        </span>
        <span className="play-poster">
          <Expand size={13} /> Photo
        </span>
      </button>
      <Heading title="India by rail" />
      <p className="lead">
        Explore the station boards behind the landmarks. For Tawang, the journey continues by road
        from Bhalukpong.
      </p>
      <div className="rows places">
        {landmarks.map(([site, place, code], i) => (
          <div className="landmark-entry" key={site}>
            <Cover
              frames={[
                ...frames('India by rail', landmarkPhotos.slice(i)),
                ...frames('India by rail', landmarkPhotos.slice(0, i)),
              ]}
              small
            />
            <button className="station-row" onClick={() => a.openStation(code)}>
              <span className="body">
                <strong>{site}</strong>
                <span>{place}</span>
              </span>
              <span className="station-suffix">{code}</span>
              <ChevronRight size={15} className="muted" />
            </button>
          </div>
        ))}
      </div>
      <WindowSeats />
      <PhotoArchive />
      <Heading title="Scenic rides" />
      <div className="ride-grid">
        {adventures.map((v, i) => (
          <RidePreview index={i} key={v.num} />
        ))}
      </div>
    </>
  )
}
export function Posters() {
  const a = useApp()
  const n = adventures.length + 1
  const touch = useRef(0)
  const next = (d: number) => a.setIntro((i) => (i + d + n) % n)
  return (
    <div className="poster-block">
      <Heading title={a.intro === 0 ? 'Explore India' : 'Scenic rides'}>
        <span className="poster-arrows">
          <button aria-label="Previous scenic ride" onClick={() => next(-1)}>
            <ChevronLeft size={16} />
          </button>
          <button aria-label="Next scenic ride" onClick={() => next(1)}>
            <ChevronRight size={16} />
          </button>
        </span>
      </Heading>
      <div
        key={a.intro}
        className="poster-swipe"
        onTouchStart={(e) => {
          touch.current = e.touches[0].clientX
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current
          if (Math.abs(dx) > 50) next(dx < 0 ? 1 : -1)
        }}
      >
        {a.intro === 0 ? (
          <button
            className="ride-preview mural"
            aria-label="Explore India by rail"
            onClick={() => a.navigate({ kind: 'india' }, { snap: 'full' })}
          >
            <Landmarks />
            <span className="ride-label">
              <strong>India by rail</strong>
              <span>Seven iconic landmarks</span>
            </span>
            <span className="play-poster">
              Explore <ArrowRight size={13} />
            </span>
          </button>
        ) : (
          <RidePreview index={a.intro - 1} />
        )}
      </div>
      <div className="dots">
        {[{ num: 'panorama', title: 'India by rail' }, ...adventures].map((v, i) => (
          <button
            key={v.num}
            aria-label={'Preview ' + v.title}
            aria-pressed={a.intro === i}
            onClick={() => a.setIntro(i)}
          />
        ))}
      </div>
    </div>
  )
}
