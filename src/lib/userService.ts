// src/lib/userService.ts
import crypto from 'crypto';
import { getAsunaAdmin, newId, escapeLikePattern } from './postgres';

export interface IUserRecord {
  id: string;
  name: string;
  email: string;
  password?: string;
  institution?: string;
  role?: string;
  phone?: string;
  country?: string;
  isAdmin?: boolean;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password: string;
  email_verified: string | null;
  image: string;
  institution: string;
  role: string;
  phone: string;
  country: string;
  created_at: string;
  updated_at: string;
}

const USER_COLUMNS =
  'id, name, email, password, email_verified, image, institution, role, phone, country, created_at, updated_at';

function mapUserRow(row: UserRow): IUserRecord {
  const role = row.role || 'Customer';
  return {
    id: row.id,
    name: row.name || row.email.split('@')[0],
    email: row.email,
    password: row.password || '',
    institution: row.institution || '',
    role,
    phone: row.phone || '',
    country: row.country || '',
    isAdmin: role.toLowerCase() === 'admin',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Hashes a plain password using PBKDF2-SHA512 (100,000 iterations).
 */
export function hashPassword(password: string): string {
  if (!password) return '';
  const salt = crypto.randomBytes(16).toString('hex');
  const iterations = 100000;
  const hash = crypto.pbkdf2Sync(password, salt, iterations, 64, 'sha512').toString('hex');
  return `pbkdf2$${iterations}$${salt}$${hash}`;
}

/**
 * Verifies a plain password against stored PBKDF2 hash (supports v2 pbkdf2$... and legacy salt:hash).
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;

  let salt = '';
  let expectedHash = '';
  let iterations = 1000;

  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const parsedIter = parseInt(parts[1], 10);
    if (!Number.isFinite(parsedIter) || parsedIter < 1000) return false;
    iterations = parsedIter;
    salt = parts[2];
    expectedHash = parts[3];
  } else if (storedHash.includes(':')) {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    salt = parts[0];
    expectedHash = parts[1];
    iterations = 1000;
  } else {
    return false;
  }

  if (!salt || !expectedHash) return false;

  const actualBuf = crypto.pbkdf2Sync(password, salt, iterations, 64, 'sha512');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Finds a user by email in Asuna PostgreSQL.
 */
export async function findUserByEmail(email: string): Promise<IUserRecord | null> {
  if (!email) return null;
  const cleanEmail = email.toLowerCase().trim();
  const db = getAsunaAdmin();

  const { data, error } = await db
    .from('users')
    .select(USER_COLUMNS)
    .ilike('email', escapeLikePattern(cleanEmail))
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return mapUserRow(data as unknown as UserRow);
}

/**
 * Creates a brand-new Customer user in Asuna PostgreSQL.
 */
export async function createUser({
  name,
  email,
  password,
  institution,
  phone,
  country,
}: {
  name: string;
  email: string;
  password: string;
  institution?: string;
  phone?: string;
  country?: string;
}): Promise<IUserRecord> {
  const cleanEmail = email.toLowerCase().trim();
  const hashedPassword = hashPassword(password);
  const id = `usr_${newId().slice(0, 12)}`;
  const db = getAsunaAdmin();

  const { data, error } = await db
    .from('users')
    .insert({
      id,
      name: name.trim(),
      email: cleanEmail,
      password: hashedPassword,
      institution: institution?.trim() || '',
      role: 'Customer',
      phone: phone?.trim() || '',
      country: country?.trim() || '',
    })
    .select(USER_COLUMNS)
    .single();

  if (error || !data) throw error || new Error('Failed to create user');
  return mapUserRow(data as unknown as UserRow);
}

/**
 * Updates editable profile information for an existing user (never alters role/isAdmin).
 */
export async function updateUserProfile(
  email: string,
  updates: {
    name?: string;
    institution?: string;
    phone?: string;
    country?: string;
  }
): Promise<IUserRecord | null> {
  const cleanEmail = email.toLowerCase().trim();
  const db = getAsunaAdmin();

  const patch: Partial<UserRow> = {
    updated_at: new Date().toISOString(),
  };
  if (updates.name !== undefined) patch.name = updates.name.trim();
  if (updates.institution !== undefined) patch.institution = updates.institution.trim();
  if (updates.phone !== undefined) patch.phone = updates.phone.trim();
  if (updates.country !== undefined) patch.country = updates.country.trim();

  const { data, error } = await db
    .from('users')
    .update(patch)
    .ilike('email', escapeLikePattern(cleanEmail))
    .select(USER_COLUMNS)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return mapUserRow(data as unknown as UserRow);
}

/**
 * Updates password for an existing user in Asuna PostgreSQL.
 */
export async function updateUserPassword(email: string, newPassword: string): Promise<boolean> {
  const cleanEmail = email.toLowerCase().trim();
  const hashedPassword = hashPassword(newPassword);
  const db = getAsunaAdmin();

  const { data, error } = await db
    .from('users')
    .update({
      password: hashedPassword,
      updated_at: new Date().toISOString(),
    })
    .ilike('email', escapeLikePattern(cleanEmail))
    .select('id');

  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}
