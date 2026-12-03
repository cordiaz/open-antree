# Production deployment

One Ubuntu server running PostgreSQL and Redis in Docker (the root `docker-compose.yml`), the API and web app as systemd services, and [Caddy](https://caddyserver.com) in front for HTTPS.

```
browser ──HTTPS──▶ Caddy :443 ─┬─ /api/* ──▶ API  127.0.0.1:4100 ─┬─▶ PostgreSQL 127.0.0.1:5432 (db antree_prod)
                               └─ else ────▶ web  127.0.0.1:3100 ─┘   Redis      127.0.0.1:6379 (db 1)
```

Production has its own checkout (`/srv/open-antree`), system user (`antree`), database (`antree_prod`) and Redis database (1), so development work and the e2e tests in another checkout never touch customer data. Only ports 22, 80 and 443 are open.

| File | Installed as |
| --- | --- |
| `Caddyfile.example` | `/etc/caddy/Caddyfile` |
| `production.env.example` | `/etc/open-antree/production.env` (root:antree, 640) |
| `systemd/open-antree-api.service`, `open-antree-web.service` | `/etc/systemd/system/` |
| `systemd/open-antree-backup.service`, `.timer` | `/etc/systemd/system/` |
| `deploy.sh` | Run from the checkout to update |
| `backup.sh` | Run daily by the timer |

## First setup

Before starting: the domain's A record (and `www`) points at the server with any DNS provider proxy turned off, and the hosting provider's firewall allows ports 80 and 443. Commands run as a sudo user from the development checkout unless noted.

1. Firewall. Allow SSH before enabling, or the session is cut off:

   ```bash
   sudo ufw allow OpenSSH
   sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp
   sudo ufw enable
   ```

2. Caddy, from its [apt repository](https://caddyserver.com/docs/install#debian-ubuntu-raspbian).

3. Database and Redis: `docker compose up -d` (ports are bound to 127.0.0.1). Create the production role and database:

   ```bash
   PW=$(openssl rand -hex 24)
   sudo docker exec -i open-antree-postgres psql -U antree -d antree -v pw="$PW" <<'EOF'
   CREATE ROLE antree_prod LOGIN PASSWORD :'pw';
   CREATE DATABASE antree_prod OWNER antree_prod;
   EOF
   ```

4. User and checkout:

   ```bash
   sudo useradd --system --create-home --home-dir /var/lib/antree --shell /usr/sbin/nologin antree
   sudo mkdir /srv/open-antree && sudo chown antree:antree /srv/open-antree
   sudo runuser -u antree -- git clone https://github.com/cordiaz/open-antree.git /srv/open-antree
   sudo runuser -u antree -- mkdir -p /srv/open-antree/apps/web/.next
   ```

5. Settings: copy `production.env.example` to `/etc/open-antree/production.env`, set `DATABASE_URL` (with `$PW`), `WEB_ORIGIN` and WhatsApp, then `sudo chown root:antree` and `sudo chmod 640` it. Values must be plain (no quotes, spaces or `$`), because both systemd and the shell read the file.

6. Services and first build:

   ```bash
   sudo cp /srv/open-antree/deploy/systemd/* /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable open-antree-api open-antree-web open-antree-backup.timer
   cd /srv/open-antree && sudo ./deploy/deploy.sh
   ```

7. Caddy site: copy `Caddyfile.example` to `/etc/caddy/Caddyfile`, replace `antree.example.com` with the domain, then `sudo systemctl reload caddy`. The certificate arrives within a minute (`journalctl -u caddy | grep "certificate obtained"`). Check with `sudo -u caddy caddy validate --config /etc/caddy/Caddyfile`; validating as root creates the log file owned by root and Caddy then fails to start.

8. First business (run in `/srv/open-antree/apps/api`):

   ```bash
   sudo runuser -u antree -- bash -c 'set -a; . /etc/open-antree/production.env; set +a;
     USER_PASSWORD=<password> pnpm tenant:create --slug <slug> --name "<Name>" \
       --admin-email <email> --admin-name "<Name>"'
   ```

   Or a public demo: `SEED_PASSWORD=<strong password> pnpm db:seed` the same way, and `DEMO_TENANT=salon-mawar` in the settings to show the demo buttons.

## Updating

After merging to `main`:

```bash
cd /srv/open-antree && sudo ./deploy/deploy.sh
```

It resets the checkout to `origin/main`, installs, builds both apps, applies migrations and restarts the services. `BRANCH=<name>` deploys another branch. Settings changes only need `sudo systemctl restart open-antree-api open-antree-web`, except `API_URL`, which the web build reads.

## Operations

| Task | Command |
| --- | --- |
| Status | `systemctl status open-antree-api open-antree-web caddy` |
| Logs | `journalctl -u open-antree-api -f` (also `-web`, `caddy`); access log `/var/log/caddy/open-antree.log` |
| Health | `curl https://<domain>/api/health` |
| Backup now | `sudo systemctl start open-antree-backup` |
| Restore | `sudo docker exec -i open-antree-postgres pg_restore -U antree --clean --if-exists -d antree_prod < /var/backups/open-antree/<file>.dump`, with the API stopped |

Backups run daily at 02:30 Asia/Jakarta into `/var/backups/open-antree` (root only) and are kept 14 days. They live on the same disk as the database, so copy them elsewhere regularly to survive losing the server.
