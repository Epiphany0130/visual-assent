#!/usr/bin/env bash
set -euo pipefail
mkdir -p public/mock/pictures
ids=(
  1506905925346-21bda4d32df4 1516035069371-29a1b244cc32
  1550745165-9bc0b252726f 1497366754035-f200968a6e72
  1541701494587-cb58502866ab 1518005020951-eccb494ad742
  1526170375885-4d8ecf77b99f 1493397212122-2b85dda8106b
  1470071459604-3b5ec3a7fe05 1487958449943-2429e8be8625
  1441974231531-c6227db76b6e 1500530855697-b586d89ba3ee
)
for i in "${!ids[@]}"; do
  n=$(printf "p%02d" $((i + 1)))
  curl -L --fail "https://images.unsplash.com/photo-${ids[$i]}?auto=format&fit=crop&w=1200&q=75" \
    -o "public/mock/pictures/${n}.jpg"
done
