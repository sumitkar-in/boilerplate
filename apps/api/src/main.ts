import './core/config/load-env';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TASK_LIMITS, ATTENDANCE_DEVICE_LIMITS } from '@boilerplate/contracts';
import { json } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { appConfig, staticEnv } from './core/config';
import { useRawBodies, useScimBodies } from './core/common/http/raw-body';

function securityHeaders(
  isProduction: boolean,
): (req: Request, res: Response, next: NextFunction) => void {
  return (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=()',
    );

    if (isProduction) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains',
      );
    }

    next();
  };
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    snapshot: !staticEnv.isProduction,
    // Nest's own bootstrap logs are buffered until app.useLogger() swaps
    // in nestjs-pino below, so nothing is lost or double-logged.
    bufferLogs: true,
  });
  const config = app.get<ReturnType<typeof appConfig>>(appConfig.KEY);
  app.useLogger(app.get(Logger));
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  if (proxyHops > 0)
    app.getHttpAdapter().getInstance().set('trust proxy', proxyHops);
  app.use(securityHeaders(config.isProduction));
  // Task CSV imports arrive in a JSON body, larger than the default 100 KB.
  // Registered first, so the global parser skips the request. Twice the CSV
  // limit leaves room for JSON escaping.
  // Keep the wrapper: Nest skips its global parser if it finds a `jsonParser`.
  const taskImport = json({ limit: TASK_LIMITS.csvBytes * 2 });
  app.use(
    '/api/v1/tasks/import',
    (req: Request, res: Response, next: NextFunction) =>
      taskImport(req, res, next),
  );
  // So do attendance terminal logs uploaded as files.
  const deviceImport = json({ limit: ATTENDANCE_DEVICE_LIMITS.fileBytes * 2 });
  app.use(
    '/api/v1/attendance/device-imports',
    (req: Request, res: Response, next: NextFunction) =>
      deviceImport(req, res, next),
  );
  useRawBodies(app);
  useScimBodies(app);
  app.setGlobalPrefix('api/v1', {
    exclude: [
      'docs',
      'docs-json',
      'metrics',
      'nestlens',
      'nestlens/{*splat}',
      '__nestlens__/{*splat}',
    ],
  });
  // The web app (apps/web, Vite dev server) is a separate origin — without
  // this every browser fetch() to the API is blocked by CORS preflight.
  app.enableCors({
    origin: config.corsOrigin,
    allowedHeaders: ['Content-Type', 'Authorization', 'x-tenant-id'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  if (!config.isProduction || config.apiDocsEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Boilerplate API')
      .setDescription('Multi-tenant modular boilerplate API')
      .setVersion('1.0')
      .addBearerAuth()
      .addApiKey(
        {
          type: 'apiKey',
          name: 'x-tenant-id',
          in: 'header',
          // Despite the header name (kept for backwards compatibility),
          // tenant-resolver.middleware.ts resolves by slug only
          // (TenantsService.findBySlug) — passing a tenant UUID here will
          // not resolve.
          description:
            'Tenant slug used to resolve the current tenant (not the tenant id, despite the header name)',
        },
        'tenant',
      )
      .build();
    const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, swaggerDocument, {
      jsonDocumentUrl: 'docs-json',
    });
  }

  await app.listen(config.port);
}
void bootstrap();
