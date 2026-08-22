#!/usr/bin/env bash
# Extract frames from a screen recording so motion can be READ rather than watched.
#
#   bash scripts/video-frames.sh <video> [fps] [outdir]
#
#   bash scripts/video-frames.sh ~/Downloads/sheet.mov          # 10fps, default out
#   bash scripts/video-frames.sh ~/Downloads/sheet.mov 20        # 20fps for fast motion
#
# WHY THIS EXISTS: a model cannot watch video, but frames at 0/80/160/240ms tell you
# everything that matters about motion — the curve, whether it overshoots, whether it
# settles or bounces, and how long it really takes. That is the same evidence a
# designer uses when scrubbing a timeline.
#
# It also builds a CONTACT SHEET (a single tiled PNG). One image read beats twenty,
# and the tiling makes the progression legible at a glance.
#
# ffmpeg is installed via `winget install Gyan.FFmpeg` but its PATH entry only
# applies to new shells, so this resolves the binary directly.
set -euo pipefail

VIDEO="${1:?usage: video-frames.sh <video> [fps] [outdir]}"
FPS="${2:-10}"
OUT="${3:-/tmp/vframes}"

FF="$(command -v ffmpeg || true)"
if [ -z "$FF" ]; then
  FF="$(find "$LOCALAPPDATA/Microsoft/WinGet/Packages" -name 'ffmpeg.exe' 2>/dev/null | head -1)"
fi
FP="$(command -v ffprobe || true)"
if [ -z "$FP" ]; then
  FP="$(find "$LOCALAPPDATA/Microsoft/WinGet/Packages" -name 'ffprobe.exe' 2>/dev/null | head -1)"
fi
[ -n "$FF" ] || { echo "ffmpeg not found — run: winget install Gyan.FFmpeg" >&2; exit 1; }

rm -rf "$OUT"; mkdir -p "$OUT"

# Duration and real frame rate first: knowing a gesture takes 380ms rather than
# "about a third of a second" is the difference between a measurement and a guess.
if [ -n "$FP" ]; then
  echo "=== source ==="
  "$FP" -v error -select_streams v:0 \
    -show_entries stream=width,height,r_frame_rate,nb_frames \
    -show_entries format=duration \
    -of default=noprint_wrappers=1 "$VIDEO"
fi

echo "=== extracting at ${FPS}fps ==="
"$FF" -loglevel error -i "$VIDEO" -vf "fps=${FPS},scale=390:-1:flags=lanczos" "$OUT/f_%03d.png"
COUNT=$(ls "$OUT"/f_*.png 2>/dev/null | wc -l)
echo "frames: $COUNT  ->  $OUT"

# Contact sheet: 5 across, so a 20-frame sequence reads as 4 rows of progression.
if [ "$COUNT" -gt 0 ]; then
  "$FF" -loglevel error -i "$OUT/f_%03d.png" \
    -vf "scale=260:-1,tile=5x$(( (COUNT + 4) / 5 )):margin=8:padding=6:color=white" \
    -frames:v 1 "$OUT/contact-sheet.png"
  echo "contact sheet: $OUT/contact-sheet.png"
  # Per-frame timing, so a finding can cite a millisecond rather than a frame number.
  awk -v fps="$FPS" -v n="$COUNT" 'BEGIN{ for(i=1;i<=n;i++) printf "f_%03d = %dms\n", i, (i-1)*1000/fps }' | head -30
fi
