# Train map calculations

These files work out where each train is: timetable lookups, track geometry, movement
between stops, and matching live reports to a train. They come from
[TrainRadar](https://github.com/CodeSarthak/trainradar) by Sarthak Aggarwal, used under the
MIT License in [LICENSE](LICENSE). Changes made here: data loading was removed from
`catalog.ts` (see `../data.ts`), and `geometry.ts` works out track extents when they are
first needed instead of downloading them.

TrainRadar's name, logo, artwork, photos and 3D models are not covered by that licence and
are not used in Safarnama.
