/** A picture of a train type, taken from our own 3D models by scripts/map-art.mjs. */
export function TrainArt({ group }: { group: number }) {
  return (
    <img className="train-art" src={'/map-art/train-' + group + '.webp'} width="132" height="78" alt="" loading="lazy" decoding="async" />
  )
}
