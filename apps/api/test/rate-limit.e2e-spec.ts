import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { DatabaseService } from './../src/database/database.service.js';
import {
  branches,
  services,
  tenants,
  tickets,
} from './../src/database/schema.js';
import { WHATSAPP_SENDER } from './../src/notifications/notifications.service.js';
import { LogSender } from './../src/notifications/whatsapp.js';
import { RedisService } from './../src/redis/redis.service.js';

// Integration test against the real PostgreSQL and Redis from docker-compose.yml.
// Limits are read per request, so each test sets the env it needs.

describe('Rate limits (e2e, real database)', () => {
  let app: INestApplication<App>;
  let database: DatabaseService;
  let redis: RedisService;
  let slug: string;
  let tenantId: string;
  let serviceId: string;
  const saved = { ...process.env };

  const take = (body: Record<string, string> = {}, ip?: string) => {
    const req = request(app.getHttpServer()).post(`/tenants/${slug}/tickets`);
    if (ip) req.set('X-Forwarded-For', ip);
    return req.send({
      serviceId,
      ...body,
      ...(body.customerPhone && { whatsappConsent: true }),
    });
  };
  const login = (ip?: string) => {
    const req = request(app.getHttpServer()).post(
      `/tenants/${slug}/auth/login`,
    );
    if (ip) req.set('X-Forwarded-For', ip);
    return req.send({ email: `nobody-${randomUUID()}@x.test`, password: 'x' });
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // Notifications on, so phone numbers are kept and counted.
      .overrideProvider(WHATSAPP_SENDER)
      .useValue(new LogSender())
      .compile();
    app = moduleRef.createNestApplication();
    // Same as main.ts.
    app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');
    await app.init();
    database = app.get(DatabaseService);
    redis = app.get(RedisService);

    slug = `rate-${randomUUID().slice(0, 8)}`;
    const db = database.db;
    const [tenant] = await db
      .insert(tenants)
      .values({ slug, name: 'Rate Test' })
      .returning();
    tenantId = tenant.id;
    const [branch] = await db
      .insert(branches)
      .values({ tenantId, name: 'Main' })
      .returning();
    const [service] = await db
      .insert(services)
      .values({ tenantId, branchId: branch.id, name: 'Cut', ticketPrefix: 'A' })
      .returning();
    serviceId = service.id;
  });

  afterEach(async () => {
    process.env = { ...saved };
    const keys = await redis.client.keys(`rate:*:${slug}:*`);
    if (keys.length) await redis.client.del(...keys);
    await database.db.delete(tickets).where(eq(tickets.tenantId, tenantId));
  });

  afterAll(async () => {
    if (tenantId) {
      await database.db.delete(tenants).where(eq(tenants.id, tenantId));
    }
    await app.close();
  });

  it('limits tickets per client IP', async () => {
    process.env.TICKET_RATE_LIMIT = '3';
    for (let i = 0; i < 3; i++) {
      await take({}, '198.51.100.7').expect(201);
    }
    const blocked = await take({}, '198.51.100.7').expect(429);
    expect(blocked.body.message).toMatch(
      /^Terlalu banyak permintaan\. Coba lagi dalam \d+ menit\.$/,
    );
    const retryAfter = Number(blocked.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(600);

    // Another client is unaffected.
    await take({}, '198.51.100.8').expect(201);
  });

  it('uses the nearest non-local address, so a client cannot spoof one', async () => {
    process.env.TICKET_RATE_LIMIT = '2';
    // A client adding its own X-Forwarded-For entry before the proxy's.
    await take({}, '10.9.9.1, 203.0.113.5').expect(201);
    await take({}, '10.9.9.2, 203.0.113.5').expect(201);
    await take({}, '10.9.9.3, 203.0.113.5').expect(429);
  });

  it('limits login attempts per client IP', async () => {
    process.env.LOGIN_RATE_LIMIT = '2';
    await login('192.0.2.10').expect(401);
    await login('192.0.2.10').expect(401);
    await login('192.0.2.10').expect(429);
    await login('192.0.2.11').expect(401);
  });

  it('caps unfinished tickets per WhatsApp number', async () => {
    process.env.MAX_ACTIVE_TICKETS_PER_PHONE = '2';
    const first = await take({ customerPhone: '0812-0000-1111' }).expect(201);
    await take({ customerPhone: '+62 812 0000 1111' }).expect(201);
    const blocked = await take({ customerPhone: '6281200001111' }).expect(409);
    expect(blocked.body.message).toBe(
      'Nomor WhatsApp ini sudah memiliki 2 tiket aktif hari ini.',
    );
    // Without a number, or with another one, is fine.
    await take().expect(201);
    await take({ customerPhone: '081200002222' }).expect(201);

    // A finished ticket frees a place.
    await database.db
      .update(tickets)
      .set({ status: 'completed' })
      .where(eq(tickets.id, first.body.id));
    await take({ customerPhone: '081200001111' }).expect(201);
  });

  it('can be turned off with 0', async () => {
    process.env.TICKET_RATE_LIMIT = '0';
    for (let i = 0; i < 5; i++) {
      await take({}, '198.51.100.9').expect(201);
    }
  });
});
