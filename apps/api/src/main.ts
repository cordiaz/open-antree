import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Behind reverse proxies on this machine (Caddy, and the Next.js /api
  // rewrite) the client's address is in X-Forwarded-For. Trusting only
  // loopback proxies makes request.ip the nearest non-local address, which a
  // client can't spoof. Rate limits depend on it.
  app.set('trust proxy', process.env.TRUST_PROXY ?? 'loopback');
  app.enableShutdownHooks();
  // Allow the web app to call the API from the browser.
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000' });
  // 3000 is taken by apps/web in development. In production API_HOST=127.0.0.1
  // keeps the API reachable only through the reverse proxy.
  const port = process.env.API_PORT ?? 4000;
  const host = process.env.API_HOST;
  await (host ? app.listen(port, host) : app.listen(port));
}
await bootstrap();
