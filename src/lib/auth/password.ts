import bcrypt from 'bcryptjs';

export const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 8 characters and include at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character (no spaces).';

export const PASSWORD_RULES = [
  {
    id: 'minLength',
    label: 'At least 8 characters',
    test: (pwd: string) => pwd.length >= 8,
  },
  {
    id: 'uppercase',
    label: 'At least 1 uppercase letter (A-Z)',
    test: (pwd: string) => /[A-Z]/.test(pwd),
  },
  {
    id: 'lowercase',
    label: 'At least 1 lowercase letter (a-z)',
    test: (pwd: string) => /[a-z]/.test(pwd),
  },
  {
    id: 'number',
    label: 'At least 1 number (0-9)',
    test: (pwd: string) => /\d/.test(pwd),
  },
  {
    id: 'special',
    label: 'At least 1 special character (!@#$%^&*)',
    test: (pwd: string) => /[^A-Za-z0-9\s]/.test(pwd),
  },
  {
    id: 'noSpaces',
    label: 'No spaces',
    test: (pwd: string) => !/\s/.test(pwd),
  },
];

export function validatePasswordStrength(password: unknown): {
  valid: boolean;
  message: string | null;
  results?: Array<{ id: string; label: string; passed: boolean }>;
} {
  if (typeof password !== 'string') {
    return { valid: false, message: PASSWORD_POLICY_MESSAGE };
  }
  const results = PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    passed: rule.test(password),
  }));
  const valid = results.every((r) => r.passed);
  return {
    valid,
    message: valid ? null : PASSWORD_POLICY_MESSAGE,
    results,
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function comparePassword(
  password: string,
  hashedPassword: string
): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword);
}
