import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { expectQueryBudget, QueryBudgetExceededError } from '@erickmorales91/nest-query-budget';
import { createApp, prisma } from '../src/main.js';
import type { INestApplication } from '@nestjs/common';

describe('posts endpoints', () => {
  let app: INestApplication;

  beforeAll(async () => {
    await prisma.post.deleteMany();
    await prisma.author.deleteMany();

    const alice = await prisma.author.create({ data: { name: 'Alice' } });
    const bob = await prisma.author.create({ data: { name: 'Bob' } });
    await prisma.post.createMany({
      data: [
        { title: 'One', authorId: alice.id },
        { title: 'Two', authorId: bob.id },
        { title: 'Three', authorId: alice.id },
      ],
    });

    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('detects repeated author queries', async () => {
    await expect(
      expectQueryBudget({
        maxQueries: 3,
        maxRepeatedPatterns: 1,
        scopeLabel: 'GET /posts/problematic',
      }).run(() => request(app.getHttpServer()).get('/posts/problematic').expect(200)),
    ).rejects.toBeInstanceOf(QueryBudgetExceededError);
  });

  it('keeps the optimized endpoint within budget', async () => {
    await expectQueryBudget({
      maxQueries: 3,
      maxExactDuplicates: 0,
      scopeLabel: 'GET /posts/optimized',
    }).run(() => request(app.getHttpServer()).get('/posts/optimized').expect(200));
  });
});
