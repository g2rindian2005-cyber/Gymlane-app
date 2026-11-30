#!/bin/bash
# Gymlane frontend EC2 — user_data
# Installs Nginx + Node 20 + git, creates the app directory and a
# placeholder page (so the ALB health check on / returns 200 before the
# first app deploy). The React app itself is deployed afterwards — see
# terraform/README.md. Idempotent: safe to re-run.
set -euxo pipefail

# --- System packages (Amazon Linux 2023) ---
dnf update -y
dnf install -y nginx git

# --- Node.js 20 (needed to build the React app on the server) ---
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
  dnf install -y nodejs
fi

# --- App directory + placeholder page (ALB health check) ---
mkdir -p /var/www/gymlane/dist
cat > /var/www/gymlane/dist/index.html <<'HTML'
<!doctype html>
<html><head><meta charset="utf-8"><title>Gymlane</title></head>
<body style="background:#0a0a0a;color:#39ff14;font-family:sans-serif;text-align:center;padding-top:20vh">
<h1>Gymlane</h1><p>Frontend server is up — the React app will be deployed here.</p>
</body></html>
HTML

# --- Nginx: serve the built app with SPA fallback ---
cat > /etc/nginx/conf.d/gymlane.conf <<'NGINX'
server {
    listen 80 default_server;
    server_name _;
    root /var/www/gymlane/dist;
    index index.html;

    # React Router SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINX
rm -f /etc/nginx/conf.d/default.conf
nginx -t
systemctl enable nginx
systemctl restart nginx

echo "Gymlane frontend server ready."
