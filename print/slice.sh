#!/usr/bin/env bash
# Slices every part with PrusaSlicer and prints weight, time and any printability warnings.
# Usage: print/slice.sh [output folder]
set -u
cd "$(dirname "$0")/.."
G=${1:-print/.cache/gcode}; mkdir -p "$G"
slice() { # profile, stl, extra options
  local n; n=$(basename "$2" .stl)
  prusa-slicer -g --load "$1" ${3:-} -o "$G/$n.gcode" "$2" >"$G/$n.log" 2>&1
  printf '%-28s %6s g  %-12s %s\n' "$n" \
    "$(sed -n 's/^; total filament used \[g\] = //p' "$G/$n.gcode")" \
    "$(sed -n 's/^; estimated printing time (normal mode) = //p' "$G/$n.gcode")" \
    "$(grep -A3 'print warning' "$G/$n.log" | grep -v '=>' | tr '\n' ' ')"
}
D=print/profile-display.ini; L=print/profile-shell.ini; T=print/stl
slice $D $T/nightfall/nightfall_top_half.stl &
slice $D $T/nightfall/nightfall_bottom_half.stl &
slice $D $T/nightfall/nightfall_stand.stl &
slice $L $T/sunrise/sunrise_shell.stl & wait
slice $L $T/sunrise/sunrise_fit_gauge.stl &
slice $L $T/sunrise/clips/sunrise_clips_14mm.stl "--perimeters 4" & wait
