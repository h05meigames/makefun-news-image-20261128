# The World — 28 November 2026

[![news-image-20261128](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/bounty/news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/h05meigames/makefun-news-image-20261128/rank.svg)](https://make.fun/bounty/news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/h05meigames/makefun-news-image-20261128/reward.svg)](https://make.fun/bounty/news-image-20261128)

An entry for the [news-image-20261128](https://make.fun/bounty/news-image-20261128)
bounty: sum up Saturday 28 November 2026's world news in a single image.

## The image

`main.ts` draws a one-page newspaper front page, **THE WORLD**, and writes
it to `<output-dir>/entry.png` (1024x1024, under 1 MiB). The front page
carries the day's stories:

- **Lead** — a blast at an explosives depot beside a middle school in
  Asadabad, Kunar province, Afghanistan kills seven students and hurts
  about 100 people; officials blame negligence at the depot — with a
  schematic map of Afghanistan marking Kunar.
- **Drones** — Russia says its air defences shot down 1,246 Ukrainian
  drones overnight, a record claim that could not be independently
  verified; Kyiv proposes a Black Sea ceasefire to let food exports flow.
- **Gaza** — an Israeli strike kills two Medecins Sans Frontieres staff
  outside a clinic in Gaza City, bringing its staff killed in Gaza to 17.
- **Victoria** — Australia's conservatives win a landslide in Victoria's
  state election, ending 12 years of Labor rule; Jess Wilson becomes the
  state's first popularly elected female premier.
- **Taiwan** — Taiwan votes in local elections across 22 cities and
  counties, with a referendum on reversing its nuclear-free energy policy,
  as China sends 33 warplanes and eight warships around the island.
- Plus a "By the numbers" band and an "Also today" strip (Germany passes a
  record 556bn euro budget for 2027, Spain votes Sunday in a snap election,
  a Peru helicopter crash kills eight, Saudi defences down a Houthi missile
  over Riyadh).

## How it works

The program uses only the Node standard library. It paints the page pixel
by pixel into a buffer, sets the type with a small single-stroke alphabet
defined in the source, and encodes the PNG by hand with `node:zlib`. There
is no network access, no randomness and no third-party module, so running it
twice writes byte-identical output.

Run it with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

When `MAKEFUN_OUTPUT_DIR` is not set, the image goes to `/output`.

## Referral

https://make.fun/r/0ene8b3q
