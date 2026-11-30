#!/bin/bash
# Gymlane backend EC2 — user_data
# Installs Node.js 20 + PM2 + git, creates the app directory and a
# .env template (placeholders only — real secrets are written during
# the app deploy, never baked into user_data). The Node/Express app
# itself is deployed afterwards — see terraform/README.md.
# Idempotent: safe to re-run.
set -euxo pipefail

# --- System packages (Amazon Linux 2023) ---
dnf update -y
dnf install -y git

# --- Node.js 20 + PM2 ---
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
  dnf install -y nodejs
fi
if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi

# --- App directory ---
mkdir -p /opt/gymlane/backend
chown -R ec2-user:ec2-user /opt/gymlane 2>/dev/null || chown -R 1000:1000 /opt/gymlane

# --- .env template (placeholders — fill in during the app deploy) ---
# The real DATABASE_URL / JWT_SECRET / QR_SECRET / SMTP values come from
# the terraform outputs and are written to /opt/gymlane/backend/.env
# by the deploy step. Nothing secret is stored in this script.
if [ ! -f /opt/gymlane/backend/.env ]; then
cat > /opt/gymlane/backend/.env <<'ENV'
# Gymlane backend — fill in during the app deploy (see terraform/README.md).
# DATABASE_URL=postgresql://gymlane_admin:<DB_PASSWORD>@<RDS_MAIN_ENDPOINT>/gymlane?schema=public
# JWT_SECRET=<generate-a-long-random-secret>
# JWT_EXPIRES_IN=7d
# PORT=5000
# NODE_ENV=production
# FRONTEND_URL=http://<ALB_DNS_NAME>
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=587
# SMTP_USER=
# SMTP_PASS=
# SMTP_FROM=Gymlane <no-reply@gymlane.local>
# QR_SECRET=<generate-a-long-random-secret>
ENV
fi

# --- PM2 ecosystem template (the app deploy starts the service) ---
if [ ! -f /opt/gymlane/backend/ecosystem.config.js ]; then
cat > /opt/gymlane/backend/ecosystem.config.js <<'JS'
module.exports = {
  apps: [{
    name: "gymlane-backend",
    cwd: "/opt/gymlane/backend",
    script: "src/index.js",
    instances: 1,
    exec_mode: "fork",
    env: { NODE_ENV: "production", PORT: 5000 },
  }],
};
JS
fi

echo "Gymlane backend server ready."
