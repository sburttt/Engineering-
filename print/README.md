# 3D-print models

Two separate models, both exterior only. Files are in millimetres and already lie flat on the bed.

| Folder | Model | Size |
| --- | --- | --- |
| `stl/nightfall/` | CX-7 NIGHTFALL display model, 1:80, with desk stand | 178 × 210 × 26 mm |
| `stl/sunrise/` | PROJECT SUNRISE clip-on shell for the original DJI Neo (not the Neo 2) | 164 × 210 × 26 mm |

Everything in these two folders fits a 220 × 220 mm bed. Weights and times are PrusaSlicer estimates for PLA and a 0.4 mm nozzle;
nothing here has been test-printed or test-flown yet.

## Nightfall

| File | Weight | Time | Notes |
| --- | --- | --- | --- |
| `nightfall_top_half.stl` | 38 g | 5 h 10 min | flat side down, no supports |
| `nightfall_bottom_half.stl` | 33 g | 4 h 40 min | flat side down, no supports |
| `nightfall_stand.stl` | 20 g | 2 h 10 min | no supports |
| `nightfall_one_piece.stl` | | | alternative for resin or a print service; needs supports on a filament printer |

Settings: `profile-display.ini` (0.16 mm layers, 3 walls, 12 % infill).

Push four 4 mm pieces of 1.75 mm filament into the holes, glue the halves together, and drop the model on the stand.
`stl/nightfall_1-72/` is the same model at 1:72 (197 × 233 × 28 mm) for a 256 mm bed: 110 g in all with the stand. Use it as
one set; its halves do not fit the 1:80 ones.

## Sunrise

| File | Weight | Time | Notes |
| --- | --- | --- | --- |
| `sunrise_fit_gauge.stl` | 5 g | 35 min | **print this first** |
| `sunrise_shell.stl` | 30 g | 3 h | flat side down, no supports, cooling fan on full |
| `clips/sunrise_clips_XXmm.stl` | 3 g | 30 min | set of six; use PETG, they have to flex |

Settings: `profile-shell.ini` (0.2 mm layers, 2 walls, 5 % infill). The slicer warns about long bridges and an
overhang: both are the ceiling inside the spine (up to about 20 mm across, hidden once mounted). If yours droops there,
turn on supports "from the build plate only"; the spine is open underneath, so they pull straight out. Lightweight (foaming) PLA should bring the weight down further.
For orange tail tips, change filament at 17.6 mm: only the tails are taller than that. Do not use carbon-filled or
metallic filament, which can block the radio and GPS.

### Fit it before you trust it

DJI publishes the Neo's overall size (130 × 157 × 48.5 mm) and propeller size (50.8 mm). The ring diameter, ring
spacing and ring height used here are **estimates**.

1. Lay the fit gauge on top of the drone, arrow forward. All four rings should line up with the propeller guards, and
   the front bar should end level with the camera.
2. Measure the height of a guard ring at its outer edge, and print the clip set of that size (8 to 20 mm).
3. If the gauge is off, measure the drone, change `sunrise.fit.json`, and run `npm run print:sunrise`. The shell, gauge
   and clips are all rebuilt to the new sizes.

To mount: drop the six clips through their slots from above, press the shell down until they click under the rings.
To remove: pull the clips outward one side at a time. Swap the battery from the rear with the shell on, if it clears.

### What it is built not to interfere with

Checked by the build on every run, against the sizes in `sunrise.fit.json`:

- **Propellers:** nothing above or below them, with at least 2 mm to spare all round.
- **Camera:** the nearest plastic ahead of the lens is 70° off-axis. The lens sees 59° (DJI's 117.6° field of view), at any tilt.
- **Downward sensors:** the shell sits entirely on top; only the clips reach down, at the outer edges.
- **Balance:** shifts back by about 1.6 mm with a 30 g shell.

### What it does change

- **Weight:** about 135 g becomes about 168 g. DJI's manual gives 135 g as the maximum take-off weight, so any add-on is
  outside what DJI supports. Owners report the Neo holding steady with about 56 g added and straining above 50 g.
- **Flight time:** roughly 13 minutes instead of 18, estimated from the extra weight alone.
- **Wind:** more area to catch gusts. Keep to calm air, low speed and no acrobatics.

First flights: over grass, hover at knee height for a minute, then land and check that every clip is tight and no
propeller has touched. Stop if it drifts, vibrates or warns about the motors. Keep it away from people, and check your
local drone rules: they can treat a modified drone differently.

## Elegoo Centauri Carbon 2 Combo

256 × 256 × 256 mm bed, four-colour CANVAS feeder. Start from ElegooSlicer's own 0.4 mm nozzle and PLA or PETG presets
(speeds, temperatures) and change only these:

| | Layer | Walls | Top / bottom layers | Infill | Supports | Brim | Filament |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nightfall halves, stand | 0.16 mm | 3 | 5 / 4 | 12 % gyroid | off | 4 mm | PLA |
| Sunrise shell | 0.2 mm | 2 | 3 / 2 | 5 % gyroid | off | 4 mm | PLA |
| Sunrise fit gauge | 0.2 mm | 2 | 3 / 2 | any | off | none | PLA |
| Sunrise clips | 0.2 mm | 4 | 3 / 2 | 100 % | off | 4 mm | PETG |

- **Which Nightfall:** the 1:72 set. It leaves about 11 mm of bed each side, so centre it and keep the brim at 4 mm.
- **Orange tail tips:** add one filament change at 17.6 mm on the sliced preview's layer slider. One change means almost no
  purge waste; painting colours elsewhere on the shell would add many changes.
- **No carbon-fibre filament on Sunrise,** although this printer can run it: carbon can block the drone's radio and GPS.
- **Weigh the finished shell.** Aim for 35 g or less with its clips; if it is heavier, lower infill first.
- Print the clips by themselves, not in the same job as PLA parts.

The weights above come from PrusaSlicer. Expect shorter times on this printer; go by ElegooSlicer's own estimate.

## Rebuild

```bash
npm install
npm run print:build    # both models, with geometry checks
npm run print:slice    # weights and times (needs PrusaSlicer)
python print/render.py sunrise_hero out.png    # scenes are in print/scenes.json (needs: pip install bpy)
```

Nightfall is sampled from the same surface functions as the website (`src/aircraft/geometry/airframe.ts`), so a change
there changes the print too. The grey drone in the pictures is a simple stand-in, not DJI's geometry.
