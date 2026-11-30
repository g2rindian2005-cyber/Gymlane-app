# Prisma — migrations & dev workflow

## Production schema

`schema.prisma` is the source of truth. Provider is **PostgreSQL**
(production target: Amazon RDS). All migrations in `migrations/` are
generated from it.

Apply on RDS / production:

```bash
npx prisma migrate deploy
```

## Local dev without PostgreSQL

If no PostgreSQL server is available locally, use the SQLite stand-in:

```bash
# schema.dev.prisma is a generated copy of schema.prisma with
# provider = "sqlite" and the @db.Decimal() annotations removed.
# Regenerate it after any change to schema.prisma:
sed -e 's/provider = "postgresql"/provider = "sqlite"/' \
    -e 's/ @db\.Decimal(10, 2)//g' \
    -e 's/ @db\.Decimal(5, 2)//g' \
    prisma/schema.prisma > prisma/schema.dev.prisma

# Apply the dev migration + seed:
npx prisma migrate dev --name <name> --schema prisma/schema.dev.prisma
node prisma/seed.js
```

The SQLite file (`dev.db`) is git-ignored. **Never ship SQLite as the
production target** — it is a dev stand-in only.

## Migrations

- `migrations/20261130103447_init/` — initial migration (applied to the
  SQLite dev DB; generated from `schema.dev.prisma`).
- `migrations/20261130103447_init_pg/migration.sql` — the equivalent
  PostgreSQL DDL (24 CREATE TABLEs), generated with
  `prisma migrate diff --from-empty --to-schema-datamodel schema.prisma`.
  Use it to create the RDS schema, or run `prisma migrate deploy`
  against RDS.

## Seed

`seed.js` creates roles, an admin, a receptionist, a trainer, the five
membership plans and three sample members with active subscriptions.
Default logins are in the root README.
