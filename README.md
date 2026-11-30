# Gymlane — Smart Gym Management & Automation System

A professional, full-stack Gym Management & Automation System for real-world gym businesses. Automates member registration, memberships, payments, QR attendance, trainer management, workout & diet plans, fitness tracking, notifications and reports.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React.js (Vite), Tailwind CSS, React Router, Axios, Recharts |
| Backend | Node.js, Express.js, REST APIs, JWT Auth, RBAC, Socket.IO |
| Database | PostgreSQL, Prisma ORM |
| Automation | node-cron scheduled jobs, Nodemailer, PDFKit invoices, QR codes |

## Panels (role-based)

- **Admin / Owner** — dashboard analytics, members, trainers, plans, finance, expenses, reports
- **Member** — profile, digital membership card, QR attendance, workout/diet plans, BMI, progress charts
- **Trainer** — assigned members, workout/diet creation, sessions, progress tracking
- **Receptionist** — member registration, QR check-in/out, renewals, payment collection

## Project Structure

```
Gymlane-app/
├── backend/                 # Node.js + Express + Prisma
│   ├── prisma/
│   │   ├── schema.prisma    # PostgreSQL schema (production / RDS)
│   │   ├── schema.dev.prisma# SQLite dev stand-in (local testing only)
│   │   ├── seed.js
│   │   └── migrations/
│   ├── src/
│   │   ├── index.js         # server entry (Express + Socket.IO)
│   │   ├── config/          # prisma client, env
│   │   ├── middleware/      # auth (JWT), RBAC, error handler
│   │   ├── routes/          # REST API routes
│   │   ├── controllers/     # request handlers
│   │   ├── services/        # email, QR, PDF invoice
│   │   ├── jobs/            # scheduled automation (node-cron)
│   │   └── utils/           # helpers
│   └── .env.example
├── frontend/                # React + Vite + Tailwind CSS
│   └── src/
│       ├── pages/           # Admin, Member, Trainer, Receptionist
│       ├── components/      # shared UI
│       ├── context/         # auth context
│       ├── api/             # axios client
│       └── hooks/ utils/
└── README.md
```

## Quick Start

### Backend

```bash
cd backend
cp .env.example .env        # fill in DATABASE_URL, JWT_SECRET, SMTP
npm install
npx prisma migrate deploy   # production (PostgreSQL)
npm run prisma:seed         # seed roles, admin, plans, sample members
npm run dev                 # http://localhost:5000
```

Local dev without PostgreSQL: the repo ships `prisma/schema.dev.prisma`
(SQLite stand-in). Use it only for local testing — production is PostgreSQL
on RDS. See `backend/prisma/README.md` for the dev workflow.

### Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

## Environment Variables (backend)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (RDS in production) |
| `JWT_SECRET` | Secret for signing JWTs |
| `JWT_EXPIRES_IN` | Token lifetime (default `7d`) |
| `PORT` | Backend port (default `5000`) |
| `FRONTEND_URL` | Frontend origin for CORS |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Email (leave blank to log to console) |
| `QR_SECRET` | Secret for signing member QR tokens |

## Default Seed Logins (change in production)

| Role | Email | Password |
|---|---|---|
| Admin | admin@gymlane.local | Admin@123 |
| Receptionist | reception@gymlane.local | Reception@123 |
| Trainer | trainer@gymlane.local | Trainer@123 |
| Member | member@gymlane.local | Member@123 |

## Deployment

Production target: **AWS** — frontend on EC2, backend on EC2, PostgreSQL on
RDS. Deployment is a separate step after the build is complete.

## Notes

- QR codes carry a server-signed token only — never raw member data.
- Never store card details or CVV. Online payment uses a test environment.
- Fitness/nutrition content is general wellness information, not medical advice.
