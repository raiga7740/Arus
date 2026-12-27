#!/usr/bin/env bash
set -euo pipefail

arus_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd -- "$arus_root"

if ! command -v codex >/dev/null 2>&1; then
  printf '%s\n' 'Codex CLI belum tersedia pada PATH.' >&2
  exit 127
fi

arus_task="${1:-Kerjakan tahap pertama yang belum selesai sesuai ROADMAP.md.}"
exec codex "Anda adalah Manager Arus. Ikuti AGENTS.md. Delegasikan tugas tahap ini kepada enam spesialis terkonfigurasi, jalankan tugas independen paralel, lalu integrasikan dan verifikasi. Tugas: $arus_task"
