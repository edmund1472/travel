#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu 24.04 EC2 instance.
# Run on the instance:  bash ec2-setup.sh
set -euo pipefail

echo "==> Installing Docker"
sudo apt-get update -y
sudo apt-get install -y docker.io docker-compose-v2 curl
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"

echo "==> Adding 2 GB swap (a 1 GB instance needs it for the JVM + Postgres)"
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

echo "==> Preparing ~/skyward"
mkdir -p ~/skyward
if [ ! -f ~/skyward/.env ]; then
  cat > ~/skyward/.env <<EOF
# Secrets for docker compose. Keep this file only on the server.
DB_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -base64 32)
SERPAPI_API_KEY=paste-your-serpapi-key-here
EOF
  chmod 600 ~/skyward/.env
  echo "Created ~/skyward/.env with a random DB password and login-token secret. Edit it to add your SerpAPI key:"
  echo "  nano ~/skyward/.env"
fi

echo "==> Done. Log out and back in so the docker group applies."
