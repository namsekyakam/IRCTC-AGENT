# Live train map

Most of this folder comes from [TrainRadar](https://github.com/CodeSarthak/trainradar) by Sarthak
Aggarwal, used under the MIT License in [LICENSE](LICENSE): the screens (`ui/`), the map, the 3D
ride (`render/`) and the calculations that work out where each train is (`core/`).

TrainRadar's name, logo, artwork, photo edits, 3D model files and its Survey of India outline are
**not** covered by that licence and are not used here. In their place:

- `render/shapes.ts`, `render/props.ts` and `render/monuments.ts` draw Safarnama's own station
  furniture, trees, people and landmarks. The trains are the ones drawn in `render/rollingStock.ts`.
- `public/map-art` holds pictures of those models, made by `scripts/map-art.mjs`.
- `public/photos` holds resized Wikimedia Commons photos. `core/photographs.json` has their credits,
  and `scripts/photo-credits.mjs` writes the credit page. Resized copies keep the original licence.
- `land.json` is Natural Earth's land. The map draws no state or country borders on purpose.

How it joins the rest of Safarnama:

- `LiveMapView.tsx` is the page. It passes Safarnama's theme, clock setting and tools in through `host.ts`.
- `steps.ts` and `ui/controller.ts` make every panel, ride and dialog a step in the browser's
  history with its own address, so back, forward, reload and links work.
- `data.ts` loads the map files from `/api/railmap`. `scripts/build-railmap.mjs` makes them.

Nothing here is downloaded until the map is opened, and the 3D engine only when someone rides.
