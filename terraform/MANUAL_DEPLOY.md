# Gymlane — Manual Deploy with Terraform

Deploy the Gymlane infrastructure yourself with Terraform. This is the same
path Muse used to deploy it live. **Verified 2026-11-30:** `terraform validate`
passes and `terraform plan` reports **"No changes"** — the state file matches
the live deployment exactly, so a manual apply is safe and does nothing
unless you changed the config.

Live site: **https://357537384714.realhandsonlabs.net**
AWS account: **357537384714** | Region: **us-east-1**

> **Current app (2026-11-30):** login is **AWS Cognito** (register → email OTP
> code → login; forgot-password on the login page). Notifications fire on
> check-in / payment / new member / diet plan, and the bell updates live.
> All of this is in the repo code — a rebuild + deploy below reproduces the
> live site exactly as it runs now. The Cognito User Pool + client + 4 role
> groups are in `main.tf`, so Terraform creates them for you.

---

## 1. Prerequisites

- Terraform installed (v1.9.8 or newer). Check with: `terraform version`
- An AWS access key for account 357537384714, saved as the
  `gymlane-deploy` profile in `~/.aws/credentials`. Test it with:
  `aws sts get-caller-identity --profile gymlane-deploy`
  (it must show account `357537384714`).
- This repo on your machine, with the Terraform files in
  `gymlane-app/terraform/`.

> If your AWS key was shared in chat or is old, delete it in the AWS console
> and create a fresh one first — old lab keys expire quickly.

## 2. Deploy / re-deploy (the commands)

Run **every** command from the `terraform/` folder — not from the repo root.

```bash
cd gymlane-app/terraform

# 1. Download the providers (only needed the first time, or after a clean checkout)
terraform init

# 2. Check the config is valid
terraform validate

# 3. See what would change (safe — changes nothing)
terraform plan

# 4. Apply the changes (Terraform asks "Do you want to perform these actions?"
#    — type yes and press Enter)
terraform apply
```

When the apply finishes, Terraform prints the outputs. Confirm it worked:

```bash
terraform output
curl -s https://357537384714.realhandsonlabs.net/api/health
# expect: {"status":"ok","service":"gymlane-backend"}
```

Then open **https://357537384714.realhandsonlabs.net** in the browser — the
login page must load.

## 2b. First-run setup (fresh deploy only — skip if re-deploying the live site)

After a **brand-new** Terraform deploy the database is empty and there are
no users yet. Do this once, in order:

```bash
# 1. Seed the database (plans + demo data) from the Backend EC2
ssh -i ~/.ssh/gymlane-deploy.pem ec2-user@3.85.228.73 \
  "cd Gymlane-app/backend && npm run prisma:seed"

# 2. Create the login accounts in Cognito (or let people self-register).
#    Easiest: open the site, click Register, and sign up — Cognito emails
#    a 6-digit OTP code to verify the email, then the account can log in.
#    To make someone an admin/trainer/receptionist, add their Cognito user
#    to the matching Cognito group (Admin / Trainer / Receptionist) in the
#    AWS Cognito console, or with:
#    aws cognito-idp admin-add-user-to-group --user-pool-id <pool-id> \
#      --username <email> --group-name Admin --profile gymlane-deploy
#    (the pool ID is in `terraform output` as cognito_user_pool_id)
```

The 4 demo logins from the live site (admin / reception / trainer / member)
only exist on the live deployment — on a fresh deploy, register your own
accounts as above.

## 3. After a code change (no Terraform needed)

Terraform only manages **infrastructure** (VPC, EC2, ALB, RDS, DNS, HTTPS).
For **app code** changes, do NOT run Terraform — deploy the code directly:

**Frontend change** (React app):
```bash
cd gymlane-app/frontend
npm run build
# Copy the WHOLE dist/ contents to the Frontend EC2 (44.199.242.202),
# preserving the assets/ subfolder, then reload Nginx.
scp -r -i ~/.ssh/gymlane-deploy.pem dist/* ec2-user@44.199.242.202:/var/www/gymlane/dist/
ssh -i ~/.ssh/gymlane-deploy.pem ec2-user@44.199.242.202 "sudo chmod -R a+rX /var/www/gymlane/dist && sudo systemctl reload nginx"
```

> **Do NOT copy a single bundle file to the dist root.** The built file
> `dist/assets/index-XXXX.js` must land in `/var/www/gymlane/dist/assets/`,
> not in `/var/www/gymlane/dist/`. If it lands in the wrong folder, the
> browser gets the HTML page instead of the JavaScript and the whole site
> shows a black screen. After copying, always check the bundle URL returns
> real JavaScript, not HTML:
> `curl -s https://357537384714.realhandsonlabs.net/assets/index-XXXX.js | head -c 100`
> (it must start with JavaScript code, not `<!doctype html>`).

**Backend change** (Node/Express):
```bash
# copy the changed backend files to the Backend EC2 (3.85.228.73), then restart PM2
scp -i ~/.ssh/gymlane-deploy.pem <changed-file> ec2-user@3.85.228.73:Gymlane-app/backend/src/<path>/
ssh -i ~/.ssh/gymlane-deploy.pem ec2-user@3.85.228.73 "cd Gymlane-app/backend && pm2 restart gymlane-api"
```

Only run `terraform apply` again when you changed an **infrastructure**
setting (a variable in `terraform.tfvars`, or `main.tf` — for example
turning HTTPS on/off or changing the domain).

**Verify after any code deploy** (the site must behave exactly like the
live one): open the site (login page loads) → log in → check the dashboard
loads → do a check-in (Membership ID) → confirm the notification bell shows
it. If the page is black, first check the bundle URL above — it is almost
always the file landing in the wrong folder.

## 4. Back up the state file (do this before every apply)

The state file `terraform.tfstate` is the record of what exists. If it is
lost, Terraform will try to create everything again. Back it up first:

```bash
cd gymlane-app/terraform
cp terraform.tfstate ~/workspace/gymlane-terraform-state-backups/tfstate-$(date +%F)-manual.tfstate
```

Backups live in `~/workspace/gymlane-terraform-state-backups/`.

## 5. NEVER do this

- **Never run Terraform from the repo root** (`gymlane-app/`). The config
  files live in `gymlane-app/terraform/` — from the root you get
  "No configuration files" and nothing works.
- **Never run from a folder that has another account's state file.**
  Terraform follows the local `terraform.tfstate`, not the account you
  think you are in. Running with the wrong state will try to recreate or
  delete the wrong deployment. Always check `terraform plan` output
  before typing `yes`.
- **Never run `terraform destroy` keyed to a resource name** (for example
  `terraform destroy -target=aws_s3_bucket.foo`). Destroy follows the
  state file — if the state is for the wrong deployment, you destroy the
  live one. If you ever need to destroy, say which deployment first and
  back up the state.
- **Never delete `terraform.tfstate`** (or `terraform.tfstate.backup`).
  Back it up (step 4) instead.
- **Never commit `terraform.tfvars` to GitHub.** It contains the database
  password. It is already in `.gitignore`. Only `terraform.tfvars.example`
  (placeholders) belongs in the repo.
- **Never run `terraform apply` with `-auto-approve`** unless you have
  already read the plan. The approval prompt is the safety check.
- **Never copy a single frontend bundle file to `/var/www/gymlane/dist/`.**
  It belongs in `/var/www/gymlane/dist/assets/`. A bundle in the wrong
  folder makes the whole site a black screen (the browser gets HTML
  instead of JavaScript). Always copy `dist/*` (whole folder) as in step 3.

## 6. If the plan shows unexpected changes

- **"No changes"** — everything matches. Safe to apply (it does nothing).
- **Only the change you intended** (for example, adding the :443 listener
  after setting `enable_https = true`) — safe to apply.
- **Resources being destroyed or recreated that you did not expect** —
  STOP. Do not type `yes`. Check that you are in the right folder, that
  `AWS_PROFILE=gymlane-deploy` is set, and that the state file belongs to
  this deployment (`terraform.tfstate` in this folder). Ask Muse before
  proceeding.

## 7. Quick reference

| What | Value |
|---|---|
| Live site (HTTPS) | https://357537384714.realhandsonlabs.net |
| ALB DNS | gymlane-alb-81587359.us-east-1.elb.amazonaws.com |
| Frontend EC2 | 44.199.242.202 (`/var/www/gymlane/dist`) |
| Backend EC2 | 3.85.228.73 (PM2 `gymlane-api`) |
| AWS profile | `gymlane-deploy` (account 357537384714) |
| Terraform folder | `gymlane-app/terraform/` |
| State file | `gymlane-app/terraform/terraform.tfstate` |
| State backups | `~/workspace/gymlane-terraform-state-backups/` |
| Domain (HTTPS cert) | 357537384714.realhandsonlabs.net |
| Old domain (cert pending) | gymlane.com — registrar nameservers not yet pointed at Route 53 |
| Auth | AWS Cognito (pool `us-east-1_U9RlxiPTG`, client `1khub7gmslt5skjlarcm4bo511`) — register → email OTP → login |
| Cognito groups | Admin / Member / Trainer / Receptionist (role comes from the group) |
| Notifications | Check-in / payment / new member / diet plan → bell updates live (Socket.IO) |
