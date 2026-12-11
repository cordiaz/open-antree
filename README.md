# open-antree

[![CI](https://github.com/cordiaz/open-antree/actions/workflows/ci.yml/badge.svg)](https://github.com/cordiaz/open-antree/actions/workflows/ci.yml)

Open Antree — Open Source Multi-Tenant Queue Management Platform built with Next.js, NestJS, PostgreSQL, Redis and Docker.

Production setup (HTTPS with Caddy, systemd, backups): [deploy/README.md](deploy/README.md).

Every push and pull request runs [CI](.github/workflows/ci.yml): formatting,
lint, typecheck, unit tests, the API end-to-end tests against PostgreSQL and
Redis, and both builds. The same checks locally, with `docker compose up -d`:

```sh
pnpm --filter api format:check && pnpm lint && pnpm typecheck && pnpm test
pnpm --filter api db:migrate && pnpm --filter api test:e2e && pnpm build
```
