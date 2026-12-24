#!/bin/sh

install_hcr() {
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) echo 'HCR supports Linux and macOS.' >&2; return 1 ;;
  esac
  case "$(uname -m)" in
    x86_64|amd64) arch=amd64 ;;
    arm64|aarch64) arch=arm64 ;;
    *) echo 'HCR supports x64 and ARM64 processors.' >&2; return 1 ;;
  esac

  url=https://github.com/rhemvi/hcr/releases/download/nightly
  archive="hcr_${os}_${arch}.tar.gz"
  bin="$HOME/.local/bin"
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  cd "$tmp"

  echo "Downloading $archive"
  curl -fsSLO "$url/$archive"
  curl -fsSLO "$url/checksums.txt"
  grep -F "  $archive" checksums.txt > checksum
  if [ "$os" = darwin ]; then
    shasum -a 256 -c checksum
  else
    sha256sum -c checksum
  fi

  tar -xzf "$archive" hcr
  mkdir -p "$bin"
  install -m 755 hcr "$bin/hcr"
  echo "Installed $bin/hcr"
}

set -eu
install_hcr
