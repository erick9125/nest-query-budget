# Nest Prisma Postgres Example

Minimal NestJS application demonstrating Nest Query Budget with Prisma and PostgreSQL.

## Setup

```bash
# from repository root
npm install
npm run build

cd examples/nest-prisma-postgres
npm install
cp .env.example .env
npx prisma generate
npx prisma db push
```

## Run tests

Requires a reachable PostgreSQL instance in `DATABASE_URL`. A throwaway one:

```bash
docker run -d --name nqb-example-pg \
  -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=query_budget_example \
  -p 5433:5432 postgres:17-alpine

export DATABASE_URL="postgresql://test:test@localhost:5433/query_budget_example?schema=public"
npx prisma db push
```

```bash
npm test
```

The first test asserts that the N+1 endpoint **exceeds** its budget, so a green
run means the library saw the queries — the Prisma client and the Nest module
share the same measurement context.

## Endpoints

- `GET /posts/problematic` — N+1 style author loading
- `GET /posts/optimized` — relational `include`
