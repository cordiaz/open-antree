import {
  BeforeApplicationShutdown,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, isNotNull, lt, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { notifications, tickets } from '../database/schema.js';

const HOUR_MS = 60 * 60 * 1000;

// Customers' names and WhatsApp numbers are only needed while their ticket is
// in line. After the retention period they are deleted from tickets and from
// the message outbox; counts and times stay for reports.
@Injectable()
export class RetentionService
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(RetentionService.name);
  // Days after a ticket is taken; at least 1 so today's line keeps working.
  readonly days: number;
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<unknown> | null = null;

  constructor(
    private readonly database: DatabaseService,
    config: ConfigService,
  ) {
    this.days = Math.max(
      1,
      Math.floor(Number(config.get('CUSTOMER_DATA_RETENTION_DAYS') ?? 1)) || 1,
    );
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.run(), HOUR_MS);
    this.timer.unref();
    void this.run();
  }

  async beforeApplicationShutdown() {
    clearInterval(this.timer);
    await this.running;
  }

  private run() {
    this.running ??= this.purge()
      .catch((error: unknown) =>
        this.logger.warn(`Customer data purge failed: ${String(error)}`),
      )
      .finally(() => (this.running = null));
    return this.running;
  }

  // Idempotent, so several API instances may run it at once.
  async purge(now = new Date()) {
    const cutoff = new Date(now.getTime() - this.days * 24 * HOUR_MS);
    const db = this.database.db;
    const purgedTickets = await db
      .update(tickets)
      .set({ customerName: null, customerPhone: null })
      .where(
        and(
          lt(tickets.createdAt, cutoff),
          or(isNotNull(tickets.customerName), isNotNull(tickets.customerPhone)),
        ),
      )
      .returning({ id: tickets.id });
    // A message still waiting this long is useless anyway; never send it.
    const purgedMessages = await db
      .update(notifications)
      .set({
        phone: null,
        status: sql`case when ${notifications.status} in ('pending', 'sending') then 'skipped'::notification_status else ${notifications.status} end`,
        lastError: sql`case when ${notifications.status} in ('pending', 'sending') then 'Kedaluwarsa: data pelanggan sudah dihapus' else ${notifications.lastError} end`,
      })
      .where(
        and(
          lt(notifications.createdAt, cutoff),
          isNotNull(notifications.phone),
        ),
      )
      .returning({ id: notifications.id });
    if (purgedTickets.length || purgedMessages.length) {
      this.logger.log(
        `Deleted customer data older than ${this.days} day(s): ${purgedTickets.length} tickets, ${purgedMessages.length} messages`,
      );
    }
    return { tickets: purgedTickets.length, messages: purgedMessages.length };
  }
}
