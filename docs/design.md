# Grill n Chill: design notes

Grill n Chill is Short Order moved out onto the patio. It keeps Short Order's
engine (the vendored WebGPU / WebGL 2 renderer, the `<three-d-stage>`, the
mesh slicer, the ticket-and-plate structure, the habit of simulating the food
rather than scripting it) and replaces everything about the cooking. A pan on
a burner is one temperature under everything in it. A charcoal grill is a
landscape of heat that the cook builds, moves food across, and watches burn
down. Every design decision below follows from making that landscape real.

Units are about an inch to a unit, temperatures are in °C throughout (the
°F setting only changes how they are written), and y is up. Everything under
`src/sim`, `src/food`, `src/geometry` and `src/game/grade.js` is plain
numbers with no scene, so it runs under `node --test`.

## The fire (`src/sim/coals.js`)

**The bed.** The firebox floor is a grid of 20 × 12 cells, one unit each,
centered under the grate. A cell holds an amount of fuel, in layers (1 is the
floor covered once; a heap tops out at 2.4 before it rolls onto its
neighbors), and how far that fuel has caught, 0 to 1. It also holds grease
and any flare burning there.

**The chimney.** The chimney holds 160 cell-layers of lump, enough to cover
two-thirds of the floor once. Lit, it catches from the bottom over about
26 seconds of game time until the top layer is lit through (`CATCH`). It can
be poured before then, and the coals poured are as lit as the chimney was, so
an early pour puts black coal on the floor that has to catch there, slowly,
from its neighbors. Pouring is a stream: held over a point, it drops coal in
jittered heaps round that point, so the cook can paint a two-zone fire, a
ring, or anything else. The bar's **two-zone** and **spread** pour it all at
once on the left or over everything.

**Burning.** A lit cell's lit fraction climbs on its own, faster with air, and
lights its four neighbors once it is past halfway. Its power is its fuel and
how lit it is, scaled by air; it burns fuel at `power × BURN`, a layer in
about half an hour at full air. The vent sets the air (shut 0.12, half 0.62,
open 1) and a shut lid takes a fifth off that. A full chimney banked on one
side keeps a lid-down kettle above 150 °C for about forty minutes with the
vent open, and longer half shut, at a lower heat.

**What the food feels.** Each cell's glow (its power plus any flare) is
blurred with a small kernel, which is what makes the edge of a bank of coals
soft. That blurred field is the radiant heat at the grate (`heatAt`). The
grate's bars follow it to a temperature of their own, with a lag
(`barAt`), so bars that have been over the coals a while are hotter than the
air between them. That is what brands grill marks, and why a grate wants
heating before the meat goes on. The air under a shut lid relaxes toward a
temperature set by the mean power of the whole bed, like an oven; open, it is
only a little warmer than the room, and lifting the lid lets the heat out
faster than closing it builds it back.

**Flare-ups.** Rendered fat drips through the grate at a few low places on
each piece and pools on the cell under it. A cell with enough grease on it,
on a hot coal, with the lid up, catches: a flare worth many times the coal's
own heat, decaying over a few seconds, and in a moment under a shut lid.
Flames reach the food as extra heat on the face over them and, much
weaker, round its sides and over its top.

## The meat (`src/sim/meat.js`)

Heat gets into food only through its surfaces, so the inside of a piece is a
1D profile: a line of layers through a slab's thickness, or rings from a
sausage's middle out to its skin. It is stepped by explicit conduction with a
diffusivity a little under that of water in meat, and each surface is pulled
toward the environment it faces, with a heat transfer coefficient for coals
(radiant and conductive), moving air, and still air.

**Wet surfaces.** Each surface starts wet. A wet surface is capped at 100 °C;
the heat that would take it past that dries it instead, at a rate set by how
far over it would have gone. Dry, it can go higher, but not far past 104 °C
(`CRUST`): juice keeps coming up to the outside and boiling off under the
crust, and the crust insulates. The heat beyond that is spent browning, not
driven inward. Without that cap a thin cut chars through in moments; with it,
the gray band under a steak's crust comes out the thickness it really is.

**Doneness is a peak.** Every layer keeps the hottest it has ever been. The
color of a cut face, the grade's doneness, and whether ground meat and chicken
are safe are all read from peaks. Resting is the same model with both faces in
room air: the outside is hotter than the middle, so the middle climbs after
the meat comes off. Carryover falls out of the model, and on a thick, hard
seared ribeye it is several degrees, which is why the ticket says to pull at
45–50 °C for a 52–57 °C steak.

**Juice.** How much juice a piece has lost is a weighted mean of a squeeze
curve of each layer's peak: nothing below 50 °C, a little to 60, then
steeply, then flattening out past 85. A cut before the rest is done loses
more on the board. Pressing a patty with the spatula squeezes out a share of
what is left, onto the coals, as grease.

**The probe.** The probe reads the center of the profile through a first
order lag of about a second, like a real instant-read. The ticket and the
grade use the reading the cook saw at the moment they pulled the meat.

## The outside (`src/food/cuts.js`, `src/sim/food.js`, `src/sim/grill.js`)

**Kinds.** Each food is a kind: a shape (slab or round), dimensions, an
outline for slabs (a ribeye's eye with its cap and tail, a patty, a lobed,
ragged thigh, a bun), how much fat it has to render, how wet it starts, how
readily it sears, and what it is (beef, ground beef, chicken, pork, corn,
bread, cheese).

**The map.** Each piece has a map of its outside. For a slab it is two grids
side by side, the −y face on the left and the +y face on the right, eight
cells to a unit, with a flag for which cells are inside the outline. For a
round piece it is the unrolled sleeve: angle across, length down. Each cell
knows its position and normal in the piece's own frame, and holds browning,
sauce, caramelized sauce, seasoning, and whether it has torn. The mesh's UVs
are computed from the same map, so a cell's state is exactly where it shows.

**Searing.** Each step, every cell is put in the grill's frame by the piece's
pose. Facing down, its temperature is the face's surface temperature plus the
heat and flames under it, scaled by how dry the face is. If it is lying on a
bar (within a small height of the grate and over one), the bar's heat goes
straight in on top. Facing up, it gets the lid's air if the lid is down.
Browning grows at a rate linear in how far past 115 °C that is, slowed by any
sauce over it. Bread browns faster than meat; cheese barely.

**Grill marks and crosshatch.** When a bar brands a cell, the brand is
recorded against the piece's yaw at the time, quantized to the four ways an
eighth of a turn can lie on parallel bars. One orientation branded is grill
marks; two, an eighth of a turn apart, is a crosshatch. The grade reads that
directly, so a crosshatch has to be earned on the grate, not inferred from
the paint.

**Sticking.** A face on an unoiled grate that has not seared far enough to
release sticks; lifting it tears away the cells lying on the bars. Oiling the
grate (the towel) wears off over a few minutes.

**Sauce.** The brush lays sauce on up-facing cells round where it passes.
Sauce stops browning under it and cooks itself instead, from glossy to
lacquered to burnt; under a shut lid it takes the oven's heat whichever way
it faces, which is how a glaze sets at the end of a cook. Sauce over the coals
for long burns.

**Brats and cheese.** A brat builds pressure once its middle passes 70 °C,
much faster over high heat, and past a threshold its casing splits: it
loses juice and shows the seam. Cheese laid on a patty rides it (it moves and
flips with it) and melts from the patty's top and the lid's air, and the view
drapes its mesh over the patty's edge as it goes.

**On the grate.** The grill keeps the pieces from overlapping by pushing their
footprints (a row of discs along each piece) apart, the newest giving way, and
keeps every disc on the grate. The footprint, not the bounding box, so an
eighth of a turn does not shove a steak off the coals.

## The look of the food (`src/food/detail.js`, `src/view/food.js`)

Each piece is drawn with a texture painted from its map, at four pixels to a
cell, and a bump map. The cell state is bilinear filtered per pixel (within a
slab's face, so the two faces never bleed), then modulated by a fine-grain
field worked out once per piece by `detailOf`:

- **lum**, how much lighter or darker each pixel is than its cell: the
  fibers of a steak, the strands of a burger, the dimples of chicken skin, the
  wrinkles of a casing, the crevices between kernels, the holes in a bun's
  crumb;
- **bump**, the same relief for the bump map;
- **char**, where a crust darkens first: the ridges of ground beef, each
  kernel of corn on its own, so a cob chars in spots rather than as a sheet;
- **seed**, the sesame on a bun's top;
- **fat**, a ribeye's marbling (seams and threads through the eye, a seam
  round it and the cap along one side) and a burger's flecks. Fat is pale on
  raw meat and browns into the crust when seared.

Colors come from ramps per kind: raw to deep brown to black for each meat,
the golden crust and the paler crumb of a bun, the kernels of corn. Cooked but
barely browned meat reads gray-brown, not raw red. Sauce reads by how
caramelized it is, and its shine (clearcoat) by how much is on.

A piece is repainted when its state has changed enough, one piece a frame,
the one that has waited longest first, so no piece is starved however slow
the frame rate is.

**Slices.** A knife cut splits the piece's solid with Short Order's slicer.
Each slice is drawn as its skin (with the piece's own texture) and its cut
faces, which get a texture painted from the peak temperature at each depth of
the profile: the crust, the gray band, the pink, with marbling through it.
Once a steak is in three or more slices, they lean over onto each other at
their bottom edge about the knife's line, so the cut faces show.

## The yard (`src/scene`)

Everything is modeled in code. The kettle-style grill is a rounded firebox
and a domed lid cast from signed distance fields (`sdf.js`, `cast.js`) in
oxblood enamel, black inside, with a coal grate, a cooking grate of round
bars at the simulation's pitch, a sliding vent, walnut handles, and a dial
thermometer on the lid whose needle reads the simulated air. The coals are
faceted lumps, six slots to a cell, shown by how much fuel there is and
lit by an additive glow (`view/coals.js`). Round it: the chimney starter, a
sheet pan, a cutting board and knife, the sauce jar and brush, the probe,
tongs, a spatula, a towel, salt and a pepper mill, a cooler and a sack of
lump, a cedar fence with string lights, and a dusk sky. Smoke, steam, flames
and sparks are pooled sprites (`view/particles.js`).

## The game (`src/game`)

`game.js` is the glue: where everything is, the pointer and the keys, the
tools, and the events the sound and the notes listen for. The clock can be
hurried, twenty times with food over the coals and sixty without, and the
grill is stepped for as long as the frame can spare rather than a fixed
number of steps, so a slow machine hurries as much as it can. A wait stops
by itself the moment the food wants the cook: the chimney ready to pour, a
side seared, a piece a couple of degrees short of its pull temperature, the
first black, a rest done. `dishes.js` is the
menu: per dish, what comes out on the sheet pan, its steps, and how each
step's progress is read off the food. `grade.js` measures the dish
(`measureDish`) and marks it (`gradeDish`), each dish on its own parts:

- **Ribeye**: doneness by peak center, crust coverage on both faces, marks
  and crosshatch, rest, slicing (count, against the grain, evenness),
  seasoning both sides, juiciness.
- **Cheeseburger**: doneness and safety, crust, cheese melt, bun toast,
  juiciness (with pressing penalized), the build on the plate.
- **BBQ chicken**: safety and tenderness, skin, glaze (with burnt sauce
  penalized), seasoning, juiciness.
- **Brats & corn**: doneness, browning all the way round (the rounded tips
  excepted), unsplit casings, corn char, plating.
- **The cookout**: each item on the plate marked on its own terms, weighted.

Char is judged on the paler three fifths of each face, which is the crust
between the grill marks: black marks are meant to be there. Notes in the
result round temperatures the way they are shown, so a steak shown as 57° is
never "past" 57°.

## Sound (`src/audio`)

All synthesized, as in Short Order: the sizzle follows the wet food on hot
iron, the fire is filtered noise that rises with the coals plus the snap of
lumps, a flare is a low whoomph, and the lid, the tongs, the match, the
probe's beep and a can opening each have their own short sound.
