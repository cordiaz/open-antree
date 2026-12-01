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
  notifications,
  services,
  tenants,
  tickets,
} from './../src/database/schema.js';
import { WHATSAPP_SENDER } from './../src/notifications/notifications.service.js';
import { LogSender } from './../src/notifications/whatsapp.js';
import { RetentionService } from './../src/retention/retention.service.js';

// Integration test against the real PostgreSQL and Redis from docker-compose.yml.

describe('Customer data consent and retention (e2e, real database)', () => {
  let app: INestApplication<App>;
  let database: DatabaseService;
  let retention: RetentionService;
  let slug: string;
  let tenantId: string;
  let branchId: string;
  let serviceId: string;

  const take = (body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post(`/tenants/${slug}/tickets`)
      .send({ serviceId, ...body });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // Notifications on, so numbers are kept.
      .overrideProvider(WHATSAPP_SENDER)
      .useValue(new LogSender())
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    database = app.get(DatabaseService);
    retention = app.get(RetentionService);

    slug = `retention-${randomUUID().slice(0, 8)}`;
    const db = database.db;
    const [tenant] = await db
      .insert(tenants)
      .values({ slug, name: 'Retention Test' })
      .returning();
    tenantId = tenant.id;
    const [branch] = await db
      .insert(branches)
      .values({ tenantId, name: 'Main' })
      .returning();
    branchId = branch.id;
    const [service] = await db
      .insert(services)
      .values({ tenantId, branchId, name: 'Cut', ticketPrefix: 'A' })
      .returning();
    serviceId = service.id;
  });

  afterAll(async () => {
    if (tenantId) {
      await database.db.delete(tenants).where(eq(tenants.id, tenantId));
    }
    await app.close();
  });

  it('tells customers how long their data is kept', async () => {
    const { body } = await request(app.getHttpServer())
      .get(`/tenants/${slug}`)
      .expect(200);
    expect(body.customerDataRetentionDays).toBe(1);
  });

  it('requires consent to keep a WhatsApp number', async () => {
    for (const consent of [undefined, false]) {
      const res = await take({
        customerPhone: '081211112222',
        whatsappConsent: consent,
      }).expect(400);
      expect(res.body.message).toBe(
        'Centang persetujuan untuk menerima notifikasi WhatsApp',
      );
    }
    await take({
      customerPhone: '081211112222',
      whatsappConsent: 'yes',
    }).expect(400);
    const ok = await take({
      customerPhone: '081211112222',
      whatsappConsent: true,
    }).expect(201);
    expect(ok.body.whatsapp).toBe('••••2222');
    // No number, no consent needed.
    await take({ customerName: 'Tanpa nomor' }).expect(201);
  });

  it('deletes names and numbers after the retention period', async () => {
    const db = database.db;
    const now = new Date();
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);
    const ticket = (number: number, createdAt: Date) => ({
      tenantId,
      branchId,
      serviceId,
      serviceDate: createdAt.toISOString().slice(0, 10),
      number: 100 + number,
      code: `A${100 + number}`,
      customerName: `Pelanggan ${number}`,
      customerPhone: `62812000000${number}`,
      createdAt,
    });
    const [old, recent] = await db
      .insert(tickets)
      .values([ticket(1, hoursAgo(25)), ticket(2, hoursAgo(23))])
      .returning();
    await db.insert(notifications).values([
      // Sent long ago: number removed, outcome kept.
      {
        tenantId,
        ticketId: old.id,
        kind: 'called',
        phone: old.customerPhone!,
        status: 'sent',
        providerMessageId: 'msg-1',
        createdAt: hoursAgo(25),
      },
      // Never delivered: never will be.
      {
        tenantId,
        ticketId: old.id,
        kind: 'near',
        phone: old.customerPhone!,
        status: 'pending',
        createdAt: hoursAgo(25),
      },
      {
        tenantId,
        ticketId: recent.id,
        kind: 'near',
        phone: recent.customerPhone!,
        status: 'sent',
        createdAt: hoursAgo(23),
      },
    ]);

    const result = await retention.purge(now);
    expect(result.tickets).toBeGreaterThanOrEqual(1);
    expect(result.messages).toBeGreaterThanOrEqual(2);

    const [oldRow] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, old.id));
    expect(oldRow).toMatchObject({
      customerName: null,
      customerPhone: null,
      code: 'A101',
    });
    const [recentRow] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, recent.id));
    expect(recentRow).toMatchObject({
      customerName: 'Pelanggan 2',
      customerPhone: '628120000002',
    });

    const messages = await db
      .select()
      .from(notifications)
      .where(eq(notifications.tenantId, tenantId));
    const byTicket = (id: string, kind: string) =>
      messages.find((m) => m.ticketId === id && m.kind === kind);
    expect(byTicket(old.id, 'called')).toMatchObject({
      phone: null,
      status: 'sent',
      providerMessageId: 'msg-1',
    });
    expect(byTicket(old.id, 'near')).toMatchObject({
      phone: null,
      status: 'skipped',
      lastError: 'Kedaluwarsa: data pelanggan sudah dihapus',
    });
    expect(byTicket(recent.id, 'near')).toMatchObject({
      phone: '628120000002',
    });

    // Running again changes nothing.
    expect(await retention.purge(now)).toEqual({ tickets: 0, messages: 0 });
  });
});
