import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import type { AuthUser } from '../auth/auth.service.js';
import { hashPassword } from '../auth/password.js';
import { SessionService } from '../auth/session.service.js';
import { DatabaseService } from '../database/database.service.js';
import { EventsService } from '../events/events.service.js';
import {
  branches,
  counters,
  services,
  tenants,
  tickets,
  users,
} from '../database/schema.js';
import { serviceDateFor } from '../queue/service-date.js';
import {
  CreateBranchDto,
  CreateCounterDto,
  CreateServiceDto,
  CreateUserDto,
  UpdateCounterDto,
  UpdateBranchDto,
  UpdateServiceDto,
  UpdateTenantDto,
  UpdateUserDto,
} from './dto.js';

// Nothing here hard-deletes: services and counters are referenced by ticket
// history, so they are deactivated instead. Deactivated items disappear from
// the customer and operator pages.
//
// Every method receives the logged-in admin; all reads and writes are scoped
// to that admin's tenant (the guard already checked it matches the URL).
@Injectable()
export class AdminService {
  constructor(
    private readonly database: DatabaseService,
    private readonly sessions: SessionService,
    private readonly events: EventsService,
  ) {}

  private get db() {
    return this.database.db;
  }

  // Business and branches

  async updateTenant(admin: AuthUser, dto: UpdateTenantDto) {
    const [tenant] = await this.db
      .update(tenants)
      .set({ name: dto.name.trim() })
      .where(eq(tenants.id, admin.tenant.id))
      .returning({ name: tenants.name });
    await this.events.publish(admin.tenant.id, { type: 'config.updated' });
    return tenant;
  }

  listBranches(admin: AuthUser) {
    return this.db
      .select(branchColumns)
      .from(branches)
      .where(eq(branches.tenantId, admin.tenant.id))
      .orderBy(asc(branches.createdAt));
  }

  async createBranch(admin: AuthUser, dto: CreateBranchDto) {
    const name = dto.name.trim();
    const [branch] = await uniqueOr409(
      this.db
        .insert(branches)
        .values({
          tenantId: admin.tenant.id,
          name,
          address: dto.address?.trim() || null,
          ...openingHours(dto),
        })
        .returning(branchColumns),
      `Cabang bernama "${name}" sudah ada`,
    );
    await this.configChanged(admin, branch.id);
    return branch;
  }

  async updateBranch(admin: AuthUser, id: string, dto: UpdateBranchDto = {}) {
    if (dto.isActive === false) {
      await this.assertCanDeactivateBranch(admin, id);
    }
    const name = dto.name?.trim();
    const changes = requireChanges({
      name,
      address:
        dto.address === undefined ? undefined : dto.address.trim() || null,
      ...openingHours(dto),
      isActive: dto.isActive,
    });
    const [branch] = await uniqueOr409(
      this.db
        .update(branches)
        .set(changes)
        .where(and(eq(branches.id, id), eq(branches.tenantId, admin.tenant.id)))
        .returning(branchColumns),
      `Cabang bernama "${name}" sudah ada`,
    );
    if (!branch) {
      throw new NotFoundException('Cabang tidak ditemukan');
    }
    await this.configChanged(admin, branch.id);
    return branch;
  }

  // A tenant keeps at least one active branch, and a branch with customers
  // still in today's line stays open until they are served or skipped.
  private async assertCanDeactivateBranch(admin: AuthUser, id: string) {
    const [{ others }] = await this.db
      .select({ others: count() })
      .from(branches)
      .where(
        and(
          eq(branches.tenantId, admin.tenant.id),
          eq(branches.isActive, true),
          sql`${branches.id} <> ${id}`,
        ),
      );
    if (others === 0) {
      throw new BadRequestException(
        'Cabang terakhir yang aktif tidak bisa dinonaktifkan',
      );
    }
    const [tenant] = await this.db
      .select({ timezone: tenants.timezone })
      .from(tenants)
      .where(eq(tenants.id, admin.tenant.id));
    const [{ active }] = await this.db
      .select({ active: count() })
      .from(tickets)
      .where(
        and(
          eq(tickets.branchId, id),
          eq(tickets.tenantId, admin.tenant.id),
          eq(tickets.serviceDate, serviceDateFor(tenant.timezone)),
          inArray(tickets.status, ['waiting', 'called', 'serving']),
        ),
      );
    if (active > 0) {
      throw new ConflictException(
        `Masih ada ${active} antrean aktif hari ini di cabang ini; selesaikan atau lewati dulu`,
      );
    }
  }

  // Services

  listServices(admin: AuthUser) {
    return this.db
      .select(serviceColumns)
      .from(services)
      .where(eq(services.tenantId, admin.tenant.id))
      .orderBy(asc(services.ticketPrefix));
  }

  async createService(admin: AuthUser, dto: CreateServiceDto) {
    await this.assertBranch(admin, dto.branchId);
    const [service] = await uniqueOr409(
      this.db
        .insert(services)
        .values({
          tenantId: admin.tenant.id,
          branchId: dto.branchId,
          name: dto.name.trim(),
          ticketPrefix: dto.ticketPrefix,
          avgServiceMinutes: dto.avgServiceMinutes,
          sessionMinutes: dto.sessionMinutes ?? null,
        })
        .returning(serviceColumns),
      `Prefix ${dto.ticketPrefix} sudah dipakai layanan lain di cabang ini`,
    );
    await this.configChanged(admin, service.branchId);
    return service;
  }

  async updateService(admin: AuthUser, id: string, dto: UpdateServiceDto = {}) {
    const changes = requireChanges({
      name: dto.name?.trim(),
      ticketPrefix: dto.ticketPrefix,
      avgServiceMinutes: dto.avgServiceMinutes,
      sessionMinutes: dto.sessionMinutes,
      isActive: dto.isActive,
    });
    const [service] = await uniqueOr409(
      this.db
        .update(services)
        .set(changes)
        .where(and(eq(services.id, id), eq(services.tenantId, admin.tenant.id)))
        .returning(serviceColumns),
      `Prefix ${dto.ticketPrefix} sudah dipakai layanan lain di cabang ini`,
    );
    if (!service) {
      throw new NotFoundException('Layanan tidak ditemukan');
    }
    await this.configChanged(admin, service.branchId);
    return service;
  }

  // Counters

  listCounters(admin: AuthUser) {
    return this.db
      .select(counterColumns)
      .from(counters)
      .where(eq(counters.tenantId, admin.tenant.id))
      .orderBy(asc(counters.name));
  }

  async createCounter(admin: AuthUser, dto: CreateCounterDto) {
    await this.assertBranch(admin, dto.branchId);
    const name = dto.name.trim();
    const [counter] = await uniqueOr409(
      this.db
        .insert(counters)
        .values({ branchId: dto.branchId, name, tenantId: admin.tenant.id })
        .returning(counterColumns),
      `Loket bernama "${name}" sudah ada di cabang ini`,
    );
    await this.configChanged(admin, counter.branchId);
    return counter;
  }

  async updateCounter(admin: AuthUser, id: string, dto: UpdateCounterDto = {}) {
    if (dto.isActive === false) {
      // Don't strand a customer who has been called to this counter.
      const [active] = await this.db
        .select({ code: tickets.code })
        .from(tickets)
        .where(
          and(
            eq(tickets.counterId, id),
            eq(tickets.tenantId, admin.tenant.id),
            inArray(tickets.status, ['called', 'serving']),
          ),
        )
        .limit(1);
      if (active) {
        throw new ConflictException(
          `Loket masih menangani ${active.code}; selesaikan atau lewati dulu`,
        );
      }
    }

    const name = dto.name?.trim();
    const changes = requireChanges({ name, isActive: dto.isActive });
    const [counter] = await uniqueOr409(
      this.db
        .update(counters)
        .set(changes)
        .where(and(eq(counters.id, id), eq(counters.tenantId, admin.tenant.id)))
        .returning(counterColumns),
      `Loket bernama "${name}" sudah ada di cabang ini`,
    );
    if (!counter) {
      throw new NotFoundException('Loket tidak ditemukan');
    }
    await this.configChanged(admin, counter.branchId);
    return counter;
  }

  // Staff accounts

  listUsers(admin: AuthUser) {
    return this.db
      .select(userColumns)
      .from(users)
      .where(eq(users.tenantId, admin.tenant.id))
      .orderBy(asc(users.createdAt));
  }

  async createUser(admin: AuthUser, dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const branchId = await this.staffBranch(admin, dto.role, dto.branchId);
    const [user] = await uniqueOr409(
      this.db
        .insert(users)
        .values({
          tenantId: admin.tenant.id,
          email,
          name: dto.name.trim(),
          role: dto.role,
          branchId,
          passwordHash: await hashPassword(dto.password),
        })
        .returning(userColumns),
      `${email} sudah punya akun`,
    );
    return user;
  }

  async updateUser(
    admin: AuthUser,
    id: string,
    dto: UpdateUserDto | undefined,
    currentToken: string | null,
  ) {
    dto ??= {};
    // An admin can't lock themselves out. Since the requester is an active
    // admin, this also guarantees the tenant always keeps one.
    if (
      id === admin.id &&
      (dto.isActive === false || dto.role === 'operator')
    ) {
      throw new BadRequestException(
        'Anda tidak bisa menonaktifkan atau menurunkan peran akun sendiri',
      );
    }

    // Becoming an admin clears the branch; an operator always keeps one.
    let branchId: string | null | undefined;
    if (dto.role !== undefined || dto.branchId !== undefined) {
      const [existing] = await this.db
        .select({ role: users.role, branchId: users.branchId })
        .from(users)
        .where(and(eq(users.id, id), eq(users.tenantId, admin.tenant.id)));
      if (!existing) {
        throw new NotFoundException('Akun tidak ditemukan');
      }
      branchId = await this.staffBranch(
        admin,
        dto.role ?? existing.role,
        dto.branchId ?? existing.branchId ?? undefined,
      );
    }

    const { password } = dto;
    const changes = requireChanges({
      name: dto.name?.trim(),
      role: dto.role,
      branchId,
      isActive: dto.isActive,
      passwordHash: password ? await hashPassword(password) : undefined,
    });
    const [user] = await this.db
      .update(users)
      .set(changes)
      .where(and(eq(users.id, id), eq(users.tenantId, admin.tenant.id)))
      .returning(userColumns);
    if (!user) {
      throw new NotFoundException('Akun tidak ditemukan');
    }

    if (password || dto.isActive === false) {
      // Keep the admin's own current session when they change their password.
      await this.sessions.destroyAllForUser(
        id,
        id === admin.id ? (currentToken ?? undefined) : undefined,
      );
      await this.events.publish(admin.tenant.id, { type: 'staff.updated' });
    }
    return user;
  }

  // The branch a staff account is tied to: an operator's (required, checked
  // to belong to this tenant), or null for an admin.
  private async staffBranch(
    admin: AuthUser,
    role: 'admin' | 'operator',
    branchId: string | undefined,
  ) {
    if (role === 'admin') {
      return null;
    }
    if (!branchId) {
      throw new BadRequestException('Pilih cabang tempat operator bertugas');
    }
    await this.assertBranch(admin, branchId);
    return branchId;
  }

  // Services and counters appear on customer and operator pages.
  private configChanged(admin: AuthUser, branchId: string) {
    return this.events.publish(admin.tenant.id, {
      type: 'config.updated',
      branchId,
    });
  }

  private async assertBranch(admin: AuthUser, branchId: string) {
    const [branch] = await this.db
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(eq(branches.id, branchId), eq(branches.tenantId, admin.tenant.id)),
      );
    if (!branch) {
      throw new NotFoundException('Cabang tidak ditemukan');
    }
  }
}

const branchColumns = {
  id: branches.id,
  name: branches.name,
  address: branches.address,
  opensAt: branches.opensAt,
  closesAt: branches.closesAt,
  isActive: branches.isActive,
};

// Opening hours from a branch DTO: both times, both null (always open), or
// neither given (unchanged).
function openingHours(dto: {
  opensAt?: string | null;
  closesAt?: string | null;
}) {
  if (dto.opensAt === undefined && dto.closesAt === undefined) {
    return {};
  }
  const opensAt = dto.opensAt ?? null;
  const closesAt = dto.closesAt ?? null;
  if ((opensAt === null) !== (closesAt === null)) {
    throw new BadRequestException(
      'Isi jam buka dan jam last order, atau kosongkan keduanya',
    );
  }
  if (opensAt !== null && opensAt === closesAt) {
    throw new BadRequestException('Jam buka dan last order tidak boleh sama');
  }
  return { opensAt, closesAt };
}

const serviceColumns = {
  id: services.id,
  branchId: services.branchId,
  name: services.name,
  ticketPrefix: services.ticketPrefix,
  avgServiceMinutes: services.avgServiceMinutes,
  sessionMinutes: services.sessionMinutes,
  isActive: services.isActive,
};

const counterColumns = {
  id: counters.id,
  branchId: counters.branchId,
  name: counters.name,
  isActive: counters.isActive,
};

// Never includes passwordHash.
const userColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  branchId: users.branchId,
  isActive: users.isActive,
  createdAt: users.createdAt,
};

// Rejects a PATCH that changes nothing (Drizzle can't run an empty UPDATE).
function requireChanges<T extends Record<string, unknown>>(changes: T): T {
  if (Object.values(changes).every((value) => value === undefined)) {
    throw new BadRequestException('Tidak ada perubahan');
  }
  return changes;
}

// Turns a unique-constraint violation (Postgres 23505) into a 409.
async function uniqueOr409<T>(query: Promise<T>, message: string): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if ((error as { cause?: { code?: string } }).cause?.code === '23505') {
      throw new ConflictException(message);
    }
    throw error;
  }
}
