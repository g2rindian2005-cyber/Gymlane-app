# Gymlane — Smart Gym Management & Automation System

Created by **Gokul Rathod** ([g2rindian2005-cyber](https://github.com/g2rindian2005-cyber))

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
├── terraform/               # AWS infrastructure (Terraform)
│   ├── main.tf              # VPC, ALB, EC2, 4× RDS, S3, Cognito, SNS, CloudWatch, Route 53
│   ├── variables.tf
│   ├── outputs.tf
│   ├── terraform.tfvars.example
│   ├── user_data/           # EC2 bootstrap scripts (Nginx, Node, PM2)
│   └── README.md            # Terraform usage guide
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

## Deployment (AWS)

Production target: **AWS** — Route 53 (`gymlane.com`) → Application Load
Balancer (HTTP :80) → Frontend EC2 (React + Nginx) + Backend EC2 (Node.js +
Express + PM2) → RDS PostgreSQL (4 databases, one per role: Admin, Member,
Trainer, Receptionist) + S3 (images + logs) + Cognito + SNS + CloudWatch.
All infrastructure is created with **Terraform** (`terraform/`). HTTPS :443
(ACM certificate) is deferred — the ALB runs on HTTP :80 for now.

### Phase 0 — Prerequisites

1. A fresh AWS key — `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`
   (lab keys expire in ~10–45 minutes, so create it right before you start)
2. A strong database password (for RDS) — pick one now, you'll use it in Phase 2
3. Terraform installed
4. (Optional) An EC2 key-pair name, if you want SSH access to the servers

### Phase 1 — Set up AWS credentials

```bash
export AWS_ACCESS_KEY_ID=<your access key>
export AWS_SECRET_ACCESS_KEY=<your secret key>
export AWS_DEFAULT_REGION=us-east-1
```

Verify the key works:

```bash
aws sts get-caller-identity
```

It should show your account ID. If it fails, the key is expired or wrong —
create a new one.

### Phase 2 — Terraform apply (build the infrastructure)

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
```

Open `terraform.tfvars` and fill in:
- `db_password` = the strong password you picked (required, no default)
- `db_username` = `gymlane_admin` (default is fine)
- `key_name` = your EC2 key-pair name (optional — leave empty to use SSM instead of SSH)
- `admin_email` = your email (optional — for SNS notifications)

Then run:

```bash
terraform init
terraform plan
terraform apply
```

Type `yes` when it asks. This takes about 10–15 minutes (RDS takes the
longest). It creates 56 resources: VPC, 2 public + 2 private subnets,
Internet Gateway, security groups, ALB, 2 EC2 instances, 4 RDS PostgreSQL
databases, 2 S3 buckets, Cognito User Pool + 4 groups, SNS topic, CloudWatch
logs + alarms, Route 53 hosted zone.

**Save these outputs** (you'll need them in the next phases):

```bash
terraform output
```

Note down:
- `alb_dns_name` — e.g. `gymlane-alb-123456789.us-east-1.elb.amazonaws.com`
- `rds_endpoints` — the 4 RDS endpoints (admin, member, trainer, reception)
- `cognito_user_pool_id` and `cognito_user_pool_client_id`
- `frontend_public_ip` and `backend_public_ip`

### Phase 3 — Deploy the backend on the Backend EC2

SSH into the Backend EC2 (use its public IP from the outputs):

```bash
ssh -i <your-key.pem> ec2-user@<backend_public_ip>
```

On the server, run:

```bash
git clone https://github.com/g2rindian2005-cyber/Gymlane-app.git
cd Gymlane-app/backend
npm install
```

Create the `.env` file:

```bash
cat > .env << 'EOF'
DATABASE_URL=postgresql://gymlane_admin:<db_password>@<gymlane-admin RDS endpoint>:5432/gymlane
JWT_SECRET=<a strong random secret — make one up, e.g. a long random string>
QR_SECRET=<another strong random secret>
FRONTEND_URL=http://<ALB DNS name>
PORT=5000
EOF
```

Replace `<db_password>`, `<gymlane-admin RDS endpoint>`, and `<ALB DNS name>`
with your real values from Phase 2.

Then set up the database and start the server:

```bash
npx prisma migrate deploy
npm run prisma:seed
pm2 start src/index.js --name gymlane-api
pm2 save
pm2 startup
```

Check it's running:

```bash
pm2 status
curl http://localhost:5000/api/health
```

You should see `gymlane-api` online and the health check return a success
response.

### Phase 4 — Deploy the frontend on the Frontend EC2

SSH into the Frontend EC2 (use its public IP from the outputs):

```bash
ssh -i <your-key.pem> ec2-user@<frontend_public_ip>
```

On the server, run:

```bash
git clone https://github.com/g2rindian2005-cyber/Gymlane-app.git
cd Gymlane-app/frontend
npm install
```

Create the `.env` file:

```bash
cat > .env << 'EOF'
VITE_API_URL=http://<ALB DNS name>/api
EOF
```

Replace `<ALB DNS name>` with your real ALB DNS name from Phase 2.

Then build and serve it:

```bash
npm run build
sudo cp -r dist/* /usr/share/nginx/html/
sudo systemctl restart nginx
sudo systemctl status nginx
```

Nginx should show as `active (running)`.

### Phase 5 — Verify it live

1. Open in your browser: `http://<ALB DNS name>`
2. You should see the Gymlane login page.
3. Log in with the seed admin account:
   - Email: `admin@gymlane.local`
   - Password: `Admin@123`
4. Check these things work:
   - Admin dashboard loads with stats
   - Members page shows the seeded members
   - QR check-in works (Receptionist panel)
   - Payments page shows the seeded payments
   - Member login works: `member@gymlane.local` / `Member@123`
   - Trainer login works: `trainer@gymlane.local` / `Trainer@123`
   - Receptionist login works: `reception@gymlane.local` / `Reception@123`

If the login page loads but login fails, check the backend:
`pm2 logs gymlane-api` on the Backend EC2, and check the `DATABASE_URL`
in `backend/.env`.

### Phase 6 — After it works (do these before real use)

1. **Change the seed passwords** — log in as admin and change all 4 seed
   accounts. The seed passwords are in this README and must not stay in
   production.
2. **Rotate the AWS key** — the key you used for the deploy was shared/used
   here; delete it in the AWS console and create a fresh one if you need it
   again.
3. **Domain (when ready):** point `gymlane.com` at the Route 53
   nameservers from `terraform output route53_name_servers`, then the site
   will open at `gymlane.com`.
4. **HTTPS (when you say so):** get an ACM certificate for `gymlane.com`,
   set `enable_https = true` in `terraform.tfvars`, add the certificate
   ARN, and run `terraform apply` again.

### Deployment summary

| # | Step | Where | Time |
|---|---|---|---|
| 0 | Get a fresh AWS key + pick a db password | AWS console | 5 min |
| 1 | Set AWS credentials, verify with `aws sts get-caller-identity` | Your machine | 2 min |
| 2 | `terraform init` → `plan` → `apply` | `terraform/` | 10–15 min |
| 3 | Backend: clone → `npm install` → `.env` → `prisma migrate deploy` → `seed` → `pm2 start` | Backend EC2 | 10 min |
| 4 | Frontend: clone → `npm install` → `.env` → `npm run build` → copy to Nginx → restart | Frontend EC2 | 10 min |
| 5 | Open `http://<ALB DNS>` and log in | Browser | 5 min |
| 6 | Change seed passwords, rotate the AWS key | App + AWS console | 5 min |

Total: about 45–60 minutes.

## Notes

- QR codes carry a server-signed token only — never raw member data.
- Never store card details or CVV. Online payment uses a test environment.
- Fitness/nutrition content is general wellness information, not medical advice.
