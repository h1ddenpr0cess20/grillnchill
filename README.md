# Grill n Chill

A charcoal grilling game, a spinoff of
[Short Order](https://github.com/h1ddenpr0cess20/short-order). Out on the
patio at dusk there is a kettle grill gone cold, a chimney starter, a bag of
lump charcoal, a sheet pan of raw food, a cutting board and a knife, a jar of
barbecue sauce and a brush, salt and a pepper mill, an instant-read probe,
tongs, a spatula you should not press with, and a plate. One ticket at a time:

| | |
|---|---|
| **Ribeye, medium-rare** | Two-zone fire, a hard sear with crosshatch marks, finished on the cool side, pulled at 45–50°, rested, and sliced against the grain. |
| **Cheeseburger** | A crust on the patty, cheese melted over it under the lid, a toasted bun — cooked through to 71° and still juicy. Don't press it. |
| **BBQ chicken thighs** | Skin crisped over the coals, cooked through gently under the lid, sauce brushed on at the very end so it glazes instead of burning. |
| **Brats & sweet corn** | Brats browned all the way round and cooked to 68–74° without splitting, and an ear of corn charred in spots. |
| **The cookout** | Everything out at once. Cook what you like, how you like; it is marked on what it is. |

Light the chimney, wait for the top coals to ash over, and pour it, all on
one side for a hot zone and a cool zone, or spread for even heat. The plate is
marked on what is actually on it.

![Over the coals: a ribeye crosshatched on the hot side with the probe in it, a patty with a slice of cheese laid over it, an ear of corn charred in spots and a bratwurst with grill marks on the cool side](docs/screenshots/desktop.jpg)

<p>
  <img src="docs/screenshots/plate.jpg" alt="A five-star plate: the ribeye sliced against the grain into seven pink slices, marked 98 out of 100" height="300">
  <img src="docs/screenshots/mobile.jpg" alt="The same grill on a phone, the ticket across the top and the bar along the bottom" height="300">
</p>

![The whole patio: the red kettle grill with its lid up, the chimney starter, the sheet pan, the cutting board, the plate and the ticket](docs/screenshots/yard.jpg)

## Run

```sh
npm install
npm run dev       # → http://localhost:5173
```

It is a static page and nothing else: no server, no keys, no network. `npm run
build` puts it in `dist/`, and the Pages workflow publishes that on every push
to `main` once Pages is switched on (Settings → Pages → Source: GitHub Actions).
It deploys to Vercel as it is, too ([`vercel.json`](vercel.json) pins the
build), with a preview for every branch.

## Playing

| | |
|---|---|
| **chimney** | Click the chimney (or **light**) to light the paper under it, and wait: the coals catch from the bottom and the top ones go gray in a few minutes. Then pick it up (`G`) and pour over the grill, a click at a time or held down: **two-zone** puts it all on the left, **spread** over the whole floor. Pour too early and half of it is still black. Empty, or clicked away from the grill, it goes back down and the view stands back. |
| **vent and lid** | The vent under the bowl (`1` `2` `3`, shut, half, open) is how much air the fire gets, so how hot it burns and how fast. The lid (`L`, or its handle) shuts the heat in like an oven and smothers flare-ups; up, the grill is only hot underneath. The gauge on the lid and the bar read the air inside. |
| **tongs** | Drag a piece to carry it: from the sheet pan to the grate, over the coals or away from them, to the board or the plate. Click it on the grate to flip it (`F`); right-click, or `R`, gives it an eighth of a turn where it lies, and that turn is how you get a crosshatch. Brats and corn roll a quarter turn at a flip. |
| **oil the grate** | `O`, or the towel: an oiled grate lets go of meat. On a dry one, meat that has not seared enough yet sticks, and pulling it tears the crust off. |
| **press** | `P`, or the spatula. The juice goes into the fire, and the patty is drier for it. Some people do it anyway. |
| **sauce** | Pick up the brush (`B`) and drag it over the food. Sauce stops a crust forming under it and cooks into a glaze itself: on with the lid down at the end it lacquers; on early over the coals it burns black. |
| **salt, pepper** | `S` and `K`, or pick them up and click the food: a pinch seasons the face that is up, and you can see it on the meat. `F` turns it over, on the sheet pan as on the grate, to do the other side. |
| **probe** | `T`, then click the meat. It reads the middle, with the lag a real one has: give it a moment to settle. It stays in until you click again. |
| **knife** | On the board the knife follows the pointer; click (or `C`) to cut. Turn the steak with `R` first so the grain runs toward you, then cut across it. |
| **wait** | `space`, or **wait**, runs the clock fast for the long parts (the chimney, the cook, a rest, a chicken thigh under the lid), and stops by itself when the food wants you: the coals ready, a side seared, nearly at temperature, starting to burn, the rest done. |
| **look** | **all · board · grill**, or `V`, or the mouse wheel. |
| **°C / °F** | The **°F** / **°C** chip switches every temperature in the game. A browser set to US English starts in Fahrenheit. |
| **serve** | The button on the ticket, or `enter`, whenever it looks right. |

Everything is also a button in the bar along the bottom, so it all works on a
phone.

### What it takes

**The fire.** The chimney holds a load of lump charcoal; each lump catches from
the ones beside it, and the chimney is ready when the top layer is lit through.
Poured, every cell of the coal bed burns on its own, faster with more air,
and spreads its heat round it, so the edge of a two-zone fire is soft, not a
line. The coals burn down over most of an hour with the lid on. Fat dripping
off the meat pools on the coals under it and, if the lid is up, catches:
a flare-up. Move the food or drop the lid.

**The crust.** Every piece of food carries a map of its own outside, cell by
cell, and every cell browns at its own rate from how hot its surface is. A wet
surface sits at the boiling point until it dries, so a steak seared straight
out of the fridge steams first. Cells lying on a hot bar get the iron's heat
straight in: those are the grill marks, and the game remembers which way the
piece was lying when each set of marks went on, so a quarter turn halfway
through one side is a crosshatch and two turns on the same angle are not.

**The middle.** Inside, each piece is a stack of thin layers (or rings, for a
sausage or an ear of corn) conducting heat inward from whatever each face
sees: coals below, air above, an oven of air under a shut lid. Taken off, the
heat already in the outside keeps moving in, so a thick steak climbs several
degrees as it rests: pull it early. Cut it before it has rested and the juice
runs out on the board.

**Doneness.** Each dish has a pull window and a target. Ground beef and
chicken have to be cooked through; a thigh is forgiving past done, a burger
loses juice quickly past it, and a brat cooked too hard over too much heat
builds up pressure until the casing splits.

**Slicing.** The knife really cuts: each slice is a new solid with its cut
faces painted from how hot each depth of the meat got, the gray band under
the crust, the pink middle, the marbling. The slices lean over onto each other
so the cut faces show. Against the grain is across the steak's long axis.

## How it works

See [the design notes](docs/design.md) for the long version. In short:

- **The coal bed is a grid.** 20 × 12 cells of fuel, each lit or not, burning
  by the air the vent lets in, spreading flame to its neighbors, with its glow
  blurred into the heat the grate sees and the bars it heats.
  [`src/sim/coals.js`](src/sim/coals.js)
- **The meat is a 1D heat problem.** A layered profile through the thickness,
  with an evaporating, wet surface and lag in the probe.
  [`src/sim/meat.js`](src/sim/meat.js)
- **The outside is a map.** Both faces of a slab, or the unrolled sleeve of a
  sausage, cell by cell: browning, sauce and glaze, seasoning, sticking, and
  the brands of each bar. [`src/sim/food.js`](src/sim/food.js),
  [`src/sim/grill.js`](src/sim/grill.js)
- **The ingredients are painted per pixel.** Each piece has a fine-grain
  field of its own, worked out once, over its map: muscle fibers and marbling
  and a fat cap on a ribeye, the strands and fat flecks of a burger, pores in
  chicken skin, the wrinkles of a casing, the kernels of an ear of corn each
  charring on its own, the crumb and the crust and the sesame of a bun. It
  sets the relief of a bump map, and where a crust goes darker first.
  [`src/food/detail.js`](src/food/detail.js), [`src/view/food.js`](src/view/food.js)
- **The knife cuts the mesh.** From Short Order: every piece is a closed
  triangle mesh, and a cut is a plane through it, with both halves capped.
  [`src/geometry/slice.js`](src/geometry/slice.js)
- **The menu is data.** Each dish is its sheet pan, its steps, how each is read
  off the food, and how its plate is marked.
  [`src/game/dishes.js`](src/game/dishes.js), [`src/game/grade.js`](src/game/grade.js)
- **Sound is synthesized.** The sizzle follows how much wet food is on hot
  iron; the fire roars with the coals and snaps; flare-ups whoomph.
  [`src/audio/sound.js`](src/audio/sound.js)

The renderer is Short Order's, from
[debater](https://github.com/h1ddenpr0cess20/debater): its WebGPU / WebGL 2
renderer is in [`src/vendor/gfx`](src/vendor/gfx), with the three.js license it
is partly ported under. Everything in the yard is modeled in code.

| Script | |
|---|---|
| `npm run dev` | Vite, with hot reload |
| `npm run build` | Bundles the game to `dist/` |
| `npm run preview` | `build`, then serve `dist/` |
| `npm test` | `node:test` over the fire, the meat, the food on the grate, the ingredient detail and the marking |
| `npm run lint` | ESLint |
