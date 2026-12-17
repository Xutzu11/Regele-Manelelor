#!/usr/bin/env bash
set -euo pipefail

PORT="${1:-3000}"

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "☁️  Instalez cloudflared în ~/.local/bin..."
  mkdir -p "$HOME/.local/bin"
  curl -fsSL "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" -o "$HOME/.local/bin/cloudflared"
  chmod +x "$HOME/.local/bin/cloudflared"
  export PATH="$HOME/.local/bin:$PATH"
fi

echo "👑 Pornesc Cloudflare Quick Tunnel spre http://localhost:${PORT}..."
echo "   Trimite link-ul https://*.trycloudflare.com prietenilor (funcționează de oriunde pe 4G/5G)!"
echo ""
exec cloudflared tunnel --url "http://localhost:${PORT}"
