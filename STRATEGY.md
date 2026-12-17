# Strategy — Deny Everything: The Cat on the Keyboard

## Concept

One frame, caught in the act. A huge blue-grey cat sprawls across an
oversized keyboard in a dark indigo room, lit by a mint-glowing monitor
that displays the gibberish it just typed (`ASDFJKL;`, `ZZZZXXXX`,
`MEOWMEOW`, `PPPP!!!!`). The denial is told three ways at once: the face
(huge round innocent eyes locked on the viewer, brows hoisted, ears pinned
back, tiny "o" mouth, tense whiskers, one sweat drop), the body language
(one front paw still buried in the keys, the other raised open in a
"wasn't me" shrug), and the props that betray it (a crooked yellow halo
floating askew, a loose keycap stuck to its forehead, its tail curled
round to hold the spacebar down, keycaps launched into the air, a mouse
trapped under its belly, a paw print smudged on the screen). No caption
text anywhere; the only lettering is the on-screen gibberish and keycap
legends, both part of the scene.

## Thumbnail readability

Pairwise judging happens small, so the composition is built from a few
very large silhouettes: cat head and body own the centre-right half of
the frame, the bright mint monitor anchors the left, and the diagonal
keyboard fills the foreground. The face is roughly 40% of the canvas
width, so the wide eyes and "o" mouth survive downscaling; the raised
shrug paw and the planted paw are both oversized and outlined thick.
Contrast does the storytelling: pale fur and cream keys against indigo,
mint screen against the dark wall, yellow halo as the single warm accent
above the head. The gibberish is set in a chunky 5x7 pixel font at a
size that stays legible as "keyboard mash" even when individual letters
blur. Palette is deliberately limited (indigo / mint / cream / grey /
yellow / pink) with one consistent dark outline weight, flat editorial
cartoon style, no gradients except the night wall.

## Render technique

`main.ts` is a dependency-free Node program (built-ins only: `node:fs`,
`node:path`, `node:zlib`). It rasterises into an RGBA pixel buffer at 2x
supersampling (2048x2048) and box-downsamples to the final 1024x1024,
which gives clean antialiased edges on the thick outlines. Shapes are
signed-distance functions — rotated ellipses, rounded rectangles,
capsule strokes, polygons, elliptical rings/arcs — each with an ink
outline band just inside its edge, so every element shares the same
cartoon contour. The keyboard is laid out in its own rotated coordinate
frame so the key grid, sockets, squashed keys and spacebar all follow
the board's diagonal. Lettering uses a hand-drawn 5x7 pixel font. The
PNG is written by a hand-rolled encoder (CRC32 table + `deflateSync`),
flat colours keep the file far below the 1 MiB limit, and output goes to
`MAKEFUN_OUTPUT_DIR` or `/output`. Everything is deterministic: the only
pseudo-randomness is a seeded generator for the dust stars.

Validation: two runs from a foreign working directory produced byte-identical 1024x1024 PNG output (70,032 bytes).
