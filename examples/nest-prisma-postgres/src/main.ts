import 'reflect-metadata';
import { Controller, Get, Inject, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
// El módulo de Nest vive en el subpath `/nest`: así importar la raíz no arrastra
// `@nestjs/common`, que es una peer opcional del paquete.
import { instrumentPrismaClient } from '@erickmorales91/nest-query-budget';
import { QueryBudgetModule } from '@erickmorales91/nest-query-budget/nest';

const basePrisma = new PrismaClient({
  log: [
    {
      emit: 'event',
      level: 'query',
    },
  ],
});

// Sin contexto explícito, el cliente graba en el contexto compartido — el mismo que
// usan `QueryBudgetModule.forRoot()` y `expectQueryBudget()`. Pasar aquí un contexto
// propio sin pasárselo también al módulo haría que el servicio no viera ninguna query.
export const prisma = instrumentPrismaClient(basePrisma);

@Injectable()
export class PostsService {
  async findAllWithNPlusOne() {
    const posts = await prisma.post.findMany();
    const result = [];
    for (const post of posts) {
      result.push({
        ...post,
        author: await prisma.author.findUnique({
          where: { id: post.authorId },
        }),
      });
    }
    return result;
  }

  async findAllOptimized() {
    return prisma.post.findMany({
      include: {
        author: true,
      },
    });
  }
}

@Controller('posts')
export class PostsController {
  // Token explícito: este ejemplo se ejecuta con tsx y Vitest, que transpilan con
  // esbuild, y esbuild no emite `design:paramtypes`. Sin el token, Nest no sabría
  // qué inyectar y el handler recibiría `undefined`. Una app compilada con `tsc`
  // o SWC puede inyectar por tipo como de costumbre.
  constructor(@Inject(PostsService) private readonly postsService: PostsService) {}

  @Get('problematic')
  problematic() {
    return this.postsService.findAllWithNPlusOne();
  }

  @Get('optimized')
  optimized() {
    return this.postsService.findAllOptimized();
  }
}

@Module({
  imports: [
    QueryBudgetModule.forRoot({
      slowQueryThresholdMs: 100,
      enabled: true,
    }),
  ],
  controllers: [PostsController],
  providers: [PostsService],
})
export class AppModule {}

export async function createApp() {
  return NestFactory.create(AppModule);
}

async function bootstrap() {
  const app = await createApp();
  await app.listen(3000);
}

const entry = process.argv[1]?.replace(/\\/g, '/');
if (entry && import.meta.url.endsWith(entry)) {
  void bootstrap();
}
