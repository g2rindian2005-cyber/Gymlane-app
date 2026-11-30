# Gymlane Build Status

## Phase 1 — DONE (2026-11-30)
- Project structure (backend/ + frontend/), Prisma schema (PostgreSQL, 24 models),
  migrations (SQLite dev + PostgreSQL DDL), seed data, README, .env.example.
- Dev DB: SQLite stand-in (no PostgreSQL available locally; apt install too slow).
  Production target remains PostgreSQL on RDS. Schema is PostgreSQL-compatible.
- Prisma engines: binaries.prisma.sh is blocked for Node's HTTP client
  (ECONNRESET) but works via curl. Local mirror at http://127.0.0.1:8080
  (PRISMA_ENGINES_MIRROR) + PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING=1.
  Keep the mirror running while generating/migrating.
- Seed verified: admin@gymlane.local / Admin@123 (plus reception/trainer/member).

## Phase 2 — DONE + TESTED (2026-11-30)
- JWT auth + RBAC (auth/authorize/loadProfile middleware), register/login/me/
  change-password, admin user management (CRUD, soft-delete).
- Tests (curl, live server): login OK, /me OK, register creates member
  GYM-2026-0004, list users = 7, member -> /users = 403, no token = 401.

## Phases 3/4/5 — DONE + TESTED (2026-11-30)
- Phase 3: members, trainers, plans, subscriptions (8 files).
- Phase 4: payments, invoices (PDFKit), expenses (7 files).
- Phase 5: QR attendance, workout/diet, fitness progress (9 files).
- All routes wired into index.js. 24 curl tests ALL PASSED (status codes).
- Deep checks: invoice INV-2026-0001 + PDF download (valid %PDF, 2246 bytes),
  QR check-in 200 -> duplicate 409 -> check-out 200 -> today list 1 record,
  BMI 24 / "Normal", finance summary revenue 1500 / expenses 2500 / profit -1000.
- Note: Prisma resolves file:./dev.db relative to the schema dir, so the
  real dev DB is backend/prisma/dev.db (an empty backend/dev.db stray file
  was deleted). QR token must come from prisma/dev.db.

## Phase 6 — DONE + TESTED (2026-11-30)
- Notification service (DB + Socket.IO push), notification routes,
  scheduled jobs (expiry reminders 7/3/0 days + auto-expire, inactive
  7-day detection, monthly report). Wired into index.js (setIo, startJobs).
- Jobs invoked manually: expiry done, inactive done (0 inactive),
  monthly report done -> notification created (2 notifications in DB).

## Design system — APPLIED (2026-11-30, user spec 10:58 UTC)
- Premium Dark + Neon Green (#39FF14, soft #A3E635, light #BEF264), matte black
  background #0A0A0A, sidebar + top navigation, dark glass cards
  (white/10 border, white/4 bg, backdrop-blur), interactive charts in neon.
- Was orange (#f97316/#ea580c) throughout; now zero orange classes remain in
  src (only internal Badge tone key 'orange', mapped to neon classes).
- Changed: src/index.css tokens, Layout (sidebar #101010, glass topbar),
  ui.jsx (Card glass, Button primary bg-neon/black text, StatCard, Badge,
  Spinner, input focus), Login, member Card gradient (black text), admin
  revenue Bar + member weight Line charts (#39FF14), all links/buttons/badges.
- Verified: `npm run build` passes (743 modules, ~1.2s; pre-existing chunk-size warning only).
- Demo artifact caught up the same day: rebuilt Premium Dark + Neon
  (11:04 UTC), then to the FitManager Pro reference UI (11:21 UTC) and its
  split-photo login page (11:28 UTC). See "FitManager UI" below — the
  demo now leads the real app on layout.

## GitHub push — DONE (2026-11-30, was BLOCKED earlier the same day)
- The earlier 403 "Resource not accessible by integration" is RESOLVED —
  the user added Gymlane-app to the Muse GitHub App installation.
- Push 1: commit 4a24b17550e440bd757676c0fecffcc0ffdfee0d, 104 files
  (backend + frontend + terraform/), pushed 17:18 IST; 3 blob SHAs verified.
- Push 2: commit 3a288f79a6ac9da4ba38c947c6e915b4479e82d5, README.md only —
  full AWS deployment guide (Phases 0–6) + terraform/ in project structure,
  pushed 17:31 IST; blob SHA verified.
- Sync record: ~/workspace/gymlane-app.muse-github-snapshot-sync.json
  (2 entries). Repo: https://github.com/g2rindian2005-cyber/Gymlane-app
- Local ~/workspace/gymlane-app/ is NOT a git repo (no .git dir) — pushes
  go through the GitHub snapshot sync, not `git push` from here.

## FitManager UI — being applied to the real app (2026-11-30, user said go 12:57 UTC)
- User's spec (11:13 UTC, with reference image): demo must match the
  FitManager Pro Neon Gym Dashboard, Gymlane branding kept. Demo artifact
  (gymlane-demo) was rebuilt to it: Admin "Welcome Back, Admin!" banner,
  5 stat cards with sparklines, Revenue chart, Membership donut,
  Recent Payments, Expiry Alerts; Member/Trainer/Receptionist dashboards
  likewise; login = split photo + form, Google/Apple buttons.
- User's go (12:57 UTC): "this is not good UI i want second image like that
  login and all" — apply the reference UI to the real app (login + all
  dashboards). At 13:01 UTC he added: all features must work properly,
  QR code also. Sidebar stays as-is (his "pahele jaisa rahendo", 12:18 UTC).
- IN PROGRESS as of 13:02 UTC: Login.jsx + admin Dashboard.jsx rewritten to
  FitManager style (split-photo login, "Welcome Back, Admin!" banner);
  member/trainer/receptionist pages + shared ui.jsx/Layout.jsx also being
  restyled. Build + push + live redeploy + QR live test NOT yet verified —
  do not claim the live site matches the demo until that is done.
- Theme tokens DO match (Premium Dark + Neon, applied 11:04 UTC run).
- Rule: use live API data only (no sample data); QR = real API token only.

## Terraform + deploy — LIVE (2026-11-30, deployed 12:35–12:54 UTC)
- Live site: http://gymlane-alb-81587359.us-east-1.elb.amazonaws.com
  (HTTP :80 only). Account 357537384714. Terraform apply: 56 resources
  (VPC, ALB, 2 EC2, 4 RDS one per role — gymlane-admin / -member /
  -trainer / -reception, 2 S3, Cognito, SNS, CloudWatch, Route 53
  gymlane.com). Frontend EC2 44.199.242.202, Backend EC2 3.85.228.73
  (PM2 gymlane-api online). State backup:
  ~/workspace/gymlane-terraform-state-backups/tfstate-2026-11-30-acct-357537384714.tfstate;
  outputs in terraform/outputs-applied.json. SSH key ~/.ssh/gymlane-deploy.pem.
- Verified live 12:54 UTC: HTTP 200, login works for all 4 seed accounts,
  members + plans return seeded data, /api/health OK; browser visual check
  passed (admin dashboard: 3 members, 1 trainer, 5 plans).
- 2 fixes during apply, pushed to GitHub (commit c32fa5a5): em-dash in SG
  descriptions -> hyphen; parentheses/apostrophe in RDS tags removed.
  Prisma migrate deploy failed (migration_lock.toml says sqlite) — fresh DB,
  so `prisma db push` synced the 24 tables instead.
- STILL OPEN: change all 4 seed passwords before real use; rotate/delete the
  AWS key the user shared in chat for this deploy (unconfirmed whether done).
- OPEN, unanswered: auth — app uses JWT + bcrypt, spec lists Cognito;
  asked 11:39 UTC, no answer yet. Do NOT assume Cognito.
- Certificate deferred by the user (11:41 UTC): HTTP first, HTTPS :443 +
  ACM later when he says so. Domain gymlane.com ownership unconfirmed
  (Route 53 zone Z0147485SB32EU0MT5Q6 — needs registrar nameserver update).
- Deploy steps (all phases, English) are in README.md "Deployment (AWS)".

## Phase 7 — DONE (2026-11-30)
- React + Vite + Tailwind v4 scaffold, API client (JWT), AuthContext,
  Layout (role-based sidebar + theme toggle), shared UI primitives,
  Login (+ member self-registration), App.jsx router (all 4 panels).
- Frontend build passes (vite build OK).

## Phases 8/9/10 — DONE (2026-11-30)
- Phase 8: Admin panel (11 pages) — dashboard w/ 6-month revenue chart,
  members, trainers, plans, subscriptions, payments, invoices, expenses,
  attendance, reports, users.
- Phase 9: Member (7) + Trainer (6) + Receptionist (6) pages.
- Phase 10: QR camera scanner (html5-qrcode), AI Fitness Assistant
  (local rule-based, real progress data, "not medical advice" disclaimer),
  NotificationsBell (wired into Layout).
- All pages wired into App.jsx; NotificationsBell in Layout header.
- Production build passes (743 modules, 1.27s; one chunk-size warning only).
- Frontend dev server serves on :5173; Vite /api proxy reaches the backend;
  login through the proxy works (ADMIN).
- Renewal endpoint verified live: POST /subscriptions/:id/renew with {}
  creates a continuation subscription (renewalOfId linked); cancel works.
- Known gaps (honest): no trainer self-edit endpoint (profile is view-only);
  no dedicated training-sessions endpoint (shows recent member activity);
  trainers cannot fetch member details/attendance (RBAC by design).
  QR camera needs HTTPS/localhost + a real device to test live.
