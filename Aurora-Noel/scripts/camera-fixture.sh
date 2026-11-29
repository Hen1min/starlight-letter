#!/usr/bin/env bash
set -euo pipefail
mkdir -p .local
curl -fsSL --retry 2 https://storage.googleapis.com/mediapipe-assets/fist.jpg -o .local/fist.jpg
curl -fsSL --retry 2 https://storage.googleapis.com/mediapipe-assets/right_hands.jpg -o .local/palm.jpg
curl -fsSL --retry 2 https://storage.googleapis.com/mediapipe-assets/victory.jpg -o .local/victory.jpg
curl -fsSL --retry 2 https://storage.googleapis.com/mediapipe-assets/thumb_up.jpg -o .local/thumb_up.jpg
sha256sum -c <<'SUMS'
43fa1cabf3f90d574accc9a56986e2ee48638ce59fc65af1846487f73bb2ef24  .local/fist.jpg
4b5134daa4cb60465535239535f9f74c2842aba3aa5fd30bf04ef5678f93d87f  .local/palm.jpg
84cb8853e3df614e0cb5c93a25e3e2f38ea5e4f92fd428ee7d867ed3479d5764  .local/victory.jpg
5d673c081ab13b8a1812269ff57047066f9c33c07db5f4178089e8cb3fdc0291  .local/thumb_up.jpg
SUMS
# Real hand photographs enter Chromium through its file-backed camera device.
fit='scale=480:360:force_original_aspect_ratio=decrease,pad=480:360:(ow-iw)/2:(oh-ih)/2,setsar=1'
ffmpeg -hide_banner -loglevel error -y -threads 1 \
  -loop 1 -framerate 8 -t 7 -i .local/palm.jpg \
  -loop 1 -framerate 8 -t 7 -i tests/fixtures/ok-sign.jpg \
  -loop 1 -framerate 8 -t 6 -i .local/palm.jpg \
  -loop 1 -framerate 8 -t 8 -i .local/fist.jpg \
  -f lavfi -t 3 -i color=c=gray:s=480x360:r=8 \
  -filter_complex "[0:v]crop=360:382:360:0,${fit}[a];[1:v]${fit}[b];[2:v]crop=360:382:360:0,${fit}[c];[3:v]${fit}[d];[4:v][a][b][c][d]concat=n=5:v=1:a=0,format=yuv420p[out]" \
  -map '[out]' -f yuv4mpegpipe .local/hands.y4m
