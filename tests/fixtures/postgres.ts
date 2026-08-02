import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { instrumentPrismaClient } from '../../src/adapters/prisma/prisma-query-adapter.js';
import { QueryBudgetContext } from '../../src/context/query-budget-context.js';

const fixtureDir = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(fixtureDir, 'prisma', 'schema.prisma');
const clientDir = path.join(fixtureDir, 'generated', 'prisma-client');

export type IntegrationPrismaClient = {
  $connect(): Promise<void>;
  $disconnect(): Promise<void>;
  $on(
    eventType: 'query',
    callback: (event: {
      timestamp: Date;
      query: string;
      params: string;
      duration: number;
      target: string;
    }) => void,
  ): void;
  $extends(extension: unknown): IntegrationPrismaClient;
  author: {
    deleteMany(): Promise<unknown>;
    create(args: { data: { name: string } }): Promise<{ id: number; name: string }>;
    count(): Promise<number>;
    findMany(): Promise<Array<{ id: number; name: string }>>;
    findUnique(args: { where: { id: number } }): Promise<{ id: number; name: string } | null>;
  };
  post: {
    deleteMany(): Promise<unknown>;
    createMany(args: {
      data: Array<{ title: string; authorId: number }>;
    }): Promise<unknown>;
    count(): Promise<number>;
    findMany(args?: {
      include?: { author: boolean };
    }): Promise<Array<{ id: number; title: string; authorId: number }>>;
  };
};

let container: StartedPostgreSqlContainer | undefined;
let prisma: IntegrationPrismaClient | undefined;
let context: QueryBudgetContext | undefined;

export async function startPostgresFixture(): Promise<{
  prisma: IntegrationPrismaClient;
  context: QueryBudgetContext;
  databaseUrl: string;
}> {
  if (prisma && container && context) {
    return { prisma, context, databaseUrl: container.getConnectionUri() };
  }

  container = await new PostgreSqlContainer('postgres:17-alpine')
    .withDatabase('query_budget_test')
    .withUsername('test')
    .withPassword('test')
    .start();

  const databaseUrl = container.getConnectionUri();
  process.env.DATABASE_URL = databaseUrl;

  execSync(`npx prisma generate --schema "${schemaPath}"`, {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });

  execSync(`npx prisma db push --schema "${schemaPath}" --skip-generate`, {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });

  const generatedModule = await import(`${pathToFileUrl(clientDir)}/index.js`);
  const PrismaClient = generatedModule.PrismaClient as new (args: {
    datasources: { db: { url: string } };
    log: Array<{ emit: 'event'; level: 'query' }>;
  }) => IntegrationPrismaClient;

  const base = new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
    log: [
      {
        emit: 'event',
        level: 'query',
      },
    ],
  });

  context = new QueryBudgetContext();
  prisma = instrumentPrismaClient(base, context);
  await prisma.$connect();
  return { prisma, context, databaseUrl };
}

export async function stopPostgresFixture(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    prisma = undefined;
  }
  context = undefined;
  if (container) {
    await container.stop();
    container = undefined;
  }
}

export async function seedAuthorsAndPosts(client: IntegrationPrismaClient): Promise<void> {
  await client.post.deleteMany();
  await client.author.deleteMany();

  const alice = await client.author.create({ data: { name: 'Alice' } });
  const bob = await client.author.create({ data: { name: 'Bob' } });
  const carol = await client.author.create({ data: { name: 'Carol' } });

  await client.post.createMany({
    data: [
      { title: 'Post 1', authorId: alice.id },
      { title: 'Post 2', authorId: bob.id },
      { title: 'Post 3', authorId: carol.id },
      { title: 'Post 4', authorId: alice.id },
      { title: 'Post 5', authorId: bob.id },
    ],
  });
}

function pathToFileUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  if (/^[A-Za-z]:/.test(normalized)) {
    return `file:///${normalized}`;
  }
  return `file://${normalized}`;
}
