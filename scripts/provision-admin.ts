import { pool, queryOne } from '../src/lib/db/pool';
import { hashPassword, validatePasswordStrength } from '../src/lib/auth/password';
import { ensureAuthRbacSchema } from '../src/features/auth/rbac.schema';

function parseArg(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const match = process.argv.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : undefined;
}

async function main() {
  await ensureAuthRbacSchema();

  const email = (parseArg('email') || process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = parseArg('password') || process.env.ADMIN_PASSWORD || '';
  const fullName = parseArg('name') || process.env.ADMIN_NAME || 'EduSphere Administrator';

  if (!email) {
    console.error('Missing admin email. Pass --email=admin@domain.com or set ADMIN_EMAIL.');
    process.exit(1);
  }

  const existing = await queryOne<{ id: number; email: string }>(
    'SELECT id, email FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [email]
  );

  if (existing) {
    await pool.query(
      "UPDATE users SET role = 'admin', account_status = 'ACTIVE', is_email_verified = TRUE, updated_at = NOW() WHERE id = $1",
      [existing.id]
    );
    console.log(`Promoted existing user ${email} (id=${existing.id}) to ACTIVE admin.`);
    await pool.end();
    return;
  }

  const check = validatePasswordStrength(password);
  if (!check.valid) {
    console.error(`Weak/missing password: ${check.message}`);
    process.exit(1);
  }

  const hashed = await hashPassword(password);
  const inserted = await queryOne<{ id: number }>(
    `INSERT INTO users (full_name, email, password, role, is_email_verified, account_status, token_version)
     VALUES ($1, $2, $3, 'admin', TRUE, 'ACTIVE', 1)
     RETURNING id`,
    [fullName, email, hashed]
  );

  console.log(`Created admin user ${email} (id=${inserted?.id}).`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
