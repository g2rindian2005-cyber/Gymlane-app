# Gymlane — Terraform (AWS infrastructure)

All AWS resources for the Gymlane Smart Gym Management System are created
by Terraform. No manual console/CLI steps are needed for the infrastructure.

## Architecture

```
Route 53 (gymlane.com)
  -> Application Load Balancer (HTTP :80 now; HTTPS :443 later)
    -> Frontend EC2 (React + Nginx)          [public subnet]
    -> Backend EC2  (Node + Express + PM2)   [public subnet]
  -> RDS PostgreSQL x4 (private subnets, not publicly accessible)
  + S3 (images bucket + logs archive bucket)
  + Cognito (User Pool + Client + Admin/Member/Trainer/Receptionist groups)
  + SNS (gymlane-notifications topic)
  + CloudWatch (log groups + CPU alarms for EC2 x2 and RDS x4)
```

### The four RDS instances (one per role/panel)

| Identifier | Database | Purpose |
|---|---|---|
| `gymlane-admin` | `gymlane` | **Admin panel database** — hosts the app's full 24-table Prisma schema today; `DATABASE_URL` points here |
| `gymlane-member` | `gymlane_member` | Member panel database (future per-panel wiring) |
| `gymlane-trainer` | `gymlane_trainer` | Trainer panel database (future per-panel wiring) |
| `gymlane-reception` | `gymlane_reception` | Receptionist panel database (future per-panel wiring) |

**Today the application uses ONE database with 24 tables (Prisma).**
These 4 per-role databases are provisioned per the user's architecture,
and wiring each panel to its own database is a separate app-integration
step. Until then, the app's full schema runs on the `gymlane-admin`
instance (its database is named `gymlane`, so the app's `DATABASE_URL`
keeps the same database name — only the host changes to the
`gymlane-admin` endpoint). The other three are not used by the app yet.
All four share one DB subnet group (private subnets) and one security
group (PostgreSQL 5432 from the EC2 security group only), and all use
db.t3.micro / PostgreSQL 16 / 20 GB gp3, Multi-AZ OFF, deletion
protection OFF, `skip_final_snapshot = true`.

### Auth note

The app currently authenticates with **JWT + bcrypt** (see
`backend/src/middleware/auth.js`), not Cognito. The Cognito User Pool,
client and the four role groups are provisioned per the user's
architecture; wiring the app to Cognito is a separate step. The pool ID
and client ID are in the Terraform outputs.

## What you need before `terraform apply`

1. **A fresh AWS key** — `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`
   (keys expire fast on lab accounts; paste/apply immediately).
2. **A strong DB password** — set `db_password` in `terraform.tfvars`.
3. **(Optional) An EC2 key pair** — set `key_name` for SSH access; leave
   it empty to use SSM Session Manager instead.
4. **Domain (for Route 53 to resolve)** — the hosted zone for
   `gymlane.com` is created here, but the domain only resolves once the
   registrar's nameservers point at the zone's nameservers (see the
   `route53_name_servers` output). Until then, use the ALB DNS name from
   the outputs.

## Usage

```bash
cd terraform

# 1. Fill in values (never commit the real file)
cp terraform.tfvars.example terraform.tfvars
# edit terraform.tfvars: db_password (required), key_name, admin_email

# 2. Initialise + check the plan
terraform init
terraform plan

# 3. Create everything (~10-15 min, mostly the 4 RDS instances)
terraform apply
```

Useful commands afterwards:

```bash
terraform output            # all URLs, endpoints, IDs
terraform output alb_dns_name
terraform output rds_main_endpoint
terraform destroy           # tear everything down
```

## How the app code is deployed onto the EC2s

`user_data` only **prepares** the servers (Nginx / Node 20 / PM2 / git,
app directories, placeholder page so the ALB health checks pass). The
app code is deployed afterwards:

**Backend** (on the backend EC2, e.g. via SSH or SSM):

```bash
cd /opt/gymlane/backend
git clone <repo-url> .            # or rsync/scp the backend/ folder
npm install --production
# write .env from the terraform outputs:
#   DATABASE_URL=postgresql://gymlane_admin:<DB_PASSWORD>@<rds_main_endpoint>/gymlane?schema=public
#   (rds_main_endpoint is the gymlane-admin instance — the app's full
#    24-table schema runs there today; the member/trainer/reception
#    databases are for future per-panel wiring)
#   JWT_SECRET=<long random secret>
#   QR_SECRET=<long random secret>
#   PORT=5000, NODE_ENV=production
#   FRONTEND_URL=http://<alb_dns_name>
#   SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM
npx prisma migrate deploy         # creates the 24 tables on gymlane-admin (database `gymlane`)
npx prisma db seed                # seed roles, admin, plans, sample members
pm2 start ecosystem.config.js
pm2 save && pm2 startup
```

**Frontend** (build, then copy the bundle to the frontend EC2):

```bash
cd frontend
npm install
# VITE_API_URL is optional: the app defaults to /api, which the ALB
# routes to the backend target group (path /api/*).
npm run build
scp -r dist/* ec2-user@<frontend-public-ip>:/var/www/gymlane/dist/
# (or rsync). Nginx serves /var/www/gymlane/dist with SPA fallback.
```

Then open `http://<alb_dns_name>` — the ALB routes `/` to the frontend
and `/api/*` to the backend. Verify with:

```bash
curl http://<alb_dns_name>/api/health   # {"status":"ok","service":"gymlane-backend"}
```

## Adding HTTPS later (certificate deferred by the user)

1. Request/validate an ACM certificate for `gymlane.com` in `us-east-1`
   (or import an existing one) and copy its ARN.
2. In `terraform.tfvars`, set:
   ```hcl
   enable_https        = true
   acm_certificate_arn = "arn:aws:acm:us-east-1:<account>:certificate/<id>"
   ```
3. Run `terraform apply` — this creates the :443 listener (with the
   same `/api/*` -> backend routing) alongside the :80 listener.
4. Optionally, change the :80 listener's default action to an
   HTTP -> HTTPS redirect.

## Costs (rough, us-east-1, lab use)

- 2x EC2 t3.micro + 4x RDS db.t3.micro + ALB: the bulk of the cost.
  Four RDS instances cost ~4x one instance — if cost matters, the
  member/trainer/reception instances can be removed later (they are not
  used by the app today).
- S3, Route 53 zone, SNS, CloudWatch logs/alarms: a few dollars/month.
- No NAT Gateway is created (deliberately, to save cost).
