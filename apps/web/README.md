# web

Open Antree frontend, built with Next.js (App Router) and Tailwind CSS. All data comes from `apps/api`.

## Development

Start the API first (see `apps/api/README.md`), then from the monorepo root:

```bash
pnpm --filter web dev
```

Open http://localhost:3000. With the demo seed (`pnpm --filter api db:seed`) the pages below work for the tenant `salon-mawar`.

## Pages

| Path | For | Description |
| --- | --- | --- |
| `/` | Everyone | Landing page. Its demo buttons open `DEMO_TENANT` (default `salon-mawar` in development; hidden in production unless set) |
| `/privacy` | Everyone | Privacy policy. Shows `CUSTOMER_DATA_RETENTION_DAYS`, and `PRIVACY_OPERATOR` / `PRIVACY_CONTACT` when set |
| `/[tenant]/queue` | Customers | With several branches, pick a branch first (`?branch=` links straight to one, e.g. from a QR code at that location; a returning customer is pointed to their ticket's branch). Pick a service, take a ticket, follow its status (ticket is remembered in the browser); optionally leave a WhatsApp number (with a consent checkbox) when the API has notifications on |
| `/[tenant]/login` | Staff | Login for operators and admins; returns to the page that asked for it |
| `/[tenant]/operator` | Operators, admins | Board of every counter in a branch (free, called or busy, with how long; for services with a session length a countdown that turns orange 5 minutes before the end and red with two beeps when it runs over) beside the waiting line; call, start, skip and complete from one screen. An operator sees only their own branch; an admin picks one with `?branch=`. `?counter=` opens one counter's screen |
| `/[tenant]/admin` | Admins | Today's numbers for the branch and business details |
| `/[tenant]/admin/branches` | Admins | Rename the business; add branches, edit name / address / ticket hours (opening time to last order), activate or deactivate |
| `/[tenant]/admin/branches/[branchId]/poster` | Admins | Printable A4 poster with a QR code to the branch's queue page (the plain queue link when the business has one branch). Uses `WEB_ORIGIN` for the link |
| `/[tenant]/admin/services` | Admins | Add services, edit name / prefix / average minutes / session length, activate or deactivate |
| `/[tenant]/admin/counters` | Admins | Add, rename, activate or deactivate counters |
| `/[tenant]/admin/users` | Admins | Add staff accounts, change name / role / an operator's branch, reset passwords, activate or deactivate |
| `/[tenant]/admin/reports` | Admins | Tickets per day, arrival hours, per service / counter figures for a date range (presets or `?from=&to=&branch=`), with CSV download of the daily table |

Pages render their first data on the server, then stay current through the API's live event stream (`lib/use-queue-events.ts`): on every queue change they refetch, usually within half a second. A "Live" indicator shows the connection; if the stream drops, the page reconnects with backoff (3 s up to 30 s) and refetches on reconnect. Polling every 30 s remains as a safety net.

Operator and admin pages redirect to `/[tenant]/login` without a session (and operators are sent away from `/admin`). Server pages forward the visitor's cookies to the API (`lib/server-api.ts`); if a session ends while a page is open, the next poll sends the user back to the login page.

## Talking to the API

- Server components call the API directly at `API_URL` (default `http://localhost:4000`).
- The browser calls `/api/...` on the web origin; `next.config.ts` rewrites it to `API_URL`, so no CORS setup or build-time URL is needed.

Set `API_URL` in `apps/web/.env.local` or the environment if the API runs elsewhere.

The typed client lives in `lib/api.ts`.
