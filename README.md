# The World — 28 November 2026

[![bounty](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/bounty/news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/h05meigames/makefun-news-image-20261128/rank.svg)](https://make.fun/bounty/news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/h05meigames/makefun-news-image-20261128/reward.svg)](https://make.fun/bounty/news-image-20261128)

A front page of **The World** for Saturday 28 November 2026, drawn entirely in code: a
1024×1024 newspaper page rendered by `main.ts` with a hand-built single-stroke alphabet
and a small PNG encoder written on top of Node's `zlib`. No images are fetched, no fonts
are loaded, and no randomness is involved — every run produces the same file.

## The stories on the page

- **Lead — Kunar, Afghanistan.** An explosion at a depot storing explosives beside a
  secondary school in Asadabad killed 7 students and injured about 100 people. Officials
  blamed negligence at the depot. A schematic map marks Kunar province in the east of
  Afghanistan.
- **Russia–Ukraine.** Russia claimed its defences shot down 1,246 Ukrainian drones
  overnight, a record claim that could not be independently verified. Kyiv proposed a
  Black Sea ceasefire.
- **Gaza.** Israeli strikes killed two Medecins Sans Frontieres staff outside a clinic in
  Gaza City. Seventeen MSF staff have now been killed in Gaza.
- **Victoria, Australia.** The Liberals won a landslide, ending 12 years of Labor rule.
  Jess Wilson becomes the first woman elected premier.
- **Taiwan.** Local elections in 22 cities and counties and a referendum on nuclear power,
  as China sent 33 fighter jets and eight warships towards the island.
- **By the numbers:** 7 · 100 · 1,246 · 123 · 33.
- **Also today:** Germany's 556 billion euro budget for 2027, Spain's by-election on
  Sunday, a helicopter crash in Peru that killed eight, and Saudi defences shooting down
  a Houthi missile over Riyadh.

## How to run

Requires Node.js 22 or newer. No packages to install.

```sh
node main.ts [output-dir]
```

The output directory defaults to `$MAKEFUN_OUTPUT_DIR`, then to `/output`. The render
writes `entry.png` there: a 1024×1024 PNG under 1 MiB. Run it twice into two different
directories and compare the files — the SHA-256 digests match.

## How it works

- `main.ts` keeps a 1024×1024 RGB buffer, draws the masthead, rules, headlines, columns,
  map and number band with Bresenham lines and filled rectangles, then encodes the buffer
  as a PNG (IHDR / IDAT / IEND) with `node:zlib` and a small CRC-32 table.
- The lettering is a single-stroke alphabet defined in the file: every glyph is a list of
  strokes on a 5×9 grid, scaled to whatever size the page needs — from the small dateline
  to the 15-unit masthead.
- The Afghanistan map is a schematic polygon with markers for Kunar (the lead story) and
  Kabul, plus a north arrow.

## Referral

https://make.fun/r/0ene8b3q

## License

MIT
