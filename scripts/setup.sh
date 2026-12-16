#!/usr/bin/env bash
# Install ClipNest's system tools and Node dependencies.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

info() { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!!\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mXX\033[0m %s\n' "$*" >&2; exit 1; }

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
fi

install_ffmpeg() {
  if command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1; then
    info "ffmpeg already installed: $(ffmpeg -version | head -n1)"
    return
  fi

  if command -v apt-get >/dev/null 2>&1; then
    info "Installing ffmpeg with apt-get"
    $SUDO apt-get update -qq
    $SUDO apt-get install -y ffmpeg
  elif command -v dnf >/dev/null 2>&1; then
    info "Installing ffmpeg with dnf"
    $SUDO dnf install -y ffmpeg
  elif command -v yum >/dev/null 2>&1; then
    info "Installing ffmpeg with yum"
    $SUDO yum install -y ffmpeg
  elif command -v pacman >/dev/null 2>&1; then
    info "Installing ffmpeg with pacman"
    $SUDO pacman -Sy --noconfirm ffmpeg
  elif command -v brew >/dev/null 2>&1; then
    info "Installing ffmpeg with Homebrew"
    brew install ffmpeg
  else
    warn "Could not detect a package manager. Install ffmpeg and ffprobe manually."
    return
  fi

  command -v ffmpeg >/dev/null 2>&1 || fail "ffmpeg installation failed."
  command -v ffprobe >/dev/null 2>&1 || fail "ffprobe installation failed."
}

install_ytdlp() {
  if command -v yt-dlp >/dev/null 2>&1; then
    info "yt-dlp already installed: $(yt-dlp --version)"
    return
  fi

  if [ -x "$HOME/.local/bin/yt-dlp" ]; then
    info "Found yt-dlp at $HOME/.local/bin/yt-dlp"
    return
  fi

  if command -v pipx >/dev/null 2>&1; then
    info "Installing yt-dlp with pipx"
    pipx install yt-dlp || true
  fi

  if ! command -v yt-dlp >/dev/null 2>&1 && command -v python3 >/dev/null 2>&1; then
    info "Installing yt-dlp with pip"
    python3 -m pip install --user -U yt-dlp || true
  fi

  if ! command -v yt-dlp >/dev/null 2>&1 && [ ! -x "$HOME/.local/bin/yt-dlp" ]; then
    info "Falling back to the standalone yt-dlp binary in .tools/"
    mkdir -p "$ROOT/.tools"
    if command -v curl >/dev/null 2>&1; then
      curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
        -o "$ROOT/.tools/yt-dlp"
    elif command -v wget >/dev/null 2>&1; then
      wget -q https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
        -O "$ROOT/.tools/yt-dlp"
    else
      fail "Need curl or wget to download yt-dlp."
    fi
    chmod +x "$ROOT/.tools/yt-dlp"
  fi
}

check_node() {
  command -v node >/dev/null 2>&1 || fail "Node.js is not installed. Install Node.js 20 or newer."
  INFO="$(node -p 'process.versions.node')"
  MAJOR="${INFO%%.*}"
  if [ "$MAJOR" -lt 20 ]; then
    fail "Node.js 20+ is required (found $INFO)."
  fi
  info "Node.js $INFO"
}

install_pytubefix() {
  if python3 -c 'import pytubefix' >/dev/null 2>&1; then
    info "pytubefix already installed (YouTube fallback enabled)"
    return
  fi

  if command -v python3 >/dev/null 2>&1; then
    info "Installing pytubefix for the YouTube fallback"
    python3 -m pip install --user -q -U pytubefix 2>/dev/null || \
      python3 -m pip install --user -q -U --break-system-packages pytubefix || \
      warn "Could not install pytubefix. YouTube will still use yt-dlp only."
  else
    warn "python3 is missing, so the pytubefix YouTube fallback is unavailable."
  fi
}

check_node
install_ffmpeg
install_ytdlp
install_pytubefix

info "Installing npm dependencies"
npm install

if python3 -c 'import curl_cffi' >/dev/null 2>&1; then
  info "curl_cffi is available (browser impersonation enabled)"
else
  warn "Optional: python3 -m pip install --user curl_cffi improves TikTok support."
fi

info "Setup complete. Start the app with: npm start"
