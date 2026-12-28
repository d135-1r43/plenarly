#!/bin/bash
# The music starts at film second 0; scene.html cuts on its downbeats.
cd "$(dirname "$0")" && node ~/.claude/skills/prodvid/scripts/mix.mjs picture.mp4 --out plenarly.mp4 \
  --music source/der-ganze-saal.wav --fade-in 0.01 --fade-out 0.6
