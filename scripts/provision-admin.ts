import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../src/lib/db/pool';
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

  const [existingRows] = await pool.query<RowDataPacket[]>(
    'SELECT id, email FROM users WHERE email = ? LIMIT 1',
    [email]
  );
  const existing = existingRows[0];

  if (existing) {
    await pool.query(
      "UPDATE users SET role = 'admin', account_status = 'ACTIVE', is_email_verified = 1, updated_at = NOW() WHERE id = ?",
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
  const [res] = await pool.query<ResultSetHeader>(
    `INSERT INTO users (full_name, email, password, role, is_email_verified, account_status, token_version)
     VALUES (?, ?, ?, 'admin', 1, 'ACTIVE', 1)`,
    [fullName, email, hashed]
  );

  console.log(`Created admin user ${email} (id=${res.insertId}).`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
