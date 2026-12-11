import { parseArgs } from 'node:util';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { hashPassword } from '../auth/password.js';
import { branches, tenants, users } from './schema.js';

// Creates a business with its first branch and admin. The admin then adds
// services, counters and staff in the web app. The password is read from
// USER_PASSWORD so it doesn't end up in shell history:
//   USER_PASSWORD='...' pnpm tenant:create --slug salon-melati \
//     --name "Salon Melati" --admin-email sari@example.com --admin-name "Sari"
const { values } = parseArgs({
  options: {
    slug: { type: 'string' },
    name: { type: 'string' },
    timezone: { type: 'string', default: 'Asia/Jakarta' },
    branch: { type: 'string', default: 'Utama' },
    'admin-email': { type: 'string' },
    'admin-name': { type: 'string' },
  },
});
const password = process.env.USER_PASSWORD;

// Lowercase words joined by single hyphens, as it appears in URLs.
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// The web app forwards /api/* to the API, and /privacy is its own page, so
// neither can be a tenant.
const RESERVED = new Set(['api', 'privacy']);

const validTimezone = (timezone: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { slug, name, timezone, branch } = values;
const adminEmail = values['admin-email']?.trim().toLowerCase();
const adminName = values['admin-name'];
if (!slug || !name || !adminEmail || !adminName || !password) {
  fail(
    'Usage: USER_PASSWORD=<password> pnpm tenant:create --slug <slug> --name <business name> ' +
      '--admin-email <email> --admin-name <name> [--timezone Asia/Jakarta] [--branch Utama]',
  );
}
if (!SLUG.test(slug) || slug.length < 3 || slug.length > 63) {
  fail(
    'Slug must be 3-63 lowercase letters, digits and single hyphens, e.g. salon-melati.',
  );
}
if (RESERVED.has(slug)) {
  fail(`Slug "${slug}" is reserved.`);
}
if (!validTimezone(timezone)) {
  fail(
    `Unknown timezone "${timezone}", e.g. Asia/Jakarta, Asia/Makassar, Asia/Jayapura.`,
  );
}
if (password.length < 8) {
  fail('USER_PASSWORD must be at least 8 characters.');
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);

try {
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const [tenant] = await tx
      .insert(tenants)
      .values({ slug: slug, name: name, timezone })
      .returning();
    await tx.insert(branches).values({ tenantId: tenant.id, name: branch });
    await tx.insert(users).values({
      tenantId: tenant.id,
      email: adminEmail,
      name: adminName,
      passwordHash,
      role: 'admin',
    });
  });
  console.log(`Created ${name} at /${slug} (${timezone}), branch "${branch}".`);
  console.log(
    `Log in at /${slug}/login as ${adminEmail} to add services, counters and staff.`,
  );
} catch (error) {
  // 23505 = unique_violation on tenants.slug.
  if ((error as { cause?: { code?: string } }).cause?.code === '23505') {
    console.error(`Slug "${slug}" is already taken.`);
    process.exitCode = 1;
  } else {
    throw error;
  }
} finally {
  await pool.end();
}
