// src/lib/postgres.ts
import crypto from 'crypto';
import { createClient, type AsunaClient } from '@asuna-in/js';

const globalForAsuna = globalThis as unknown as {
  __pharmaviveAsunaAdmin?: AsunaClient;
};

/**
 * Returns the server-side Asuna PostgreSQL REST client authenticated with ASUNA_SERVICE_KEY.
 * The service_role key bypasses Row-Level Security and must only be used on the server.
 */
export function getAsunaAdmin(): AsunaClient {
  if (globalForAsuna.__pharmaviveAsunaAdmin) {
    return globalForAsuna.__pharmaviveAsunaAdmin;
  }

  const apiUrl = process.env.ASUNA_API_URL || process.env.NEXT_PUBLIC_ASUNA_API_URL;
  const serviceKey = process.env.ASUNA_SERVICE_KEY;

  if (!apiUrl || !serviceKey) {
    throw new Error('ASUNA_API_URL and ASUNA_SERVICE_KEY environment variables are required.');
  }

  const client = createClient(apiUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefresh: false,
    },
  });

  globalForAsuna.__pharmaviveAsunaAdmin = client;
  return client;
}

export function newId(): string {
  return crypto.randomBytes(12).toString('hex');
}

export function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybe = err as { code?: string; status?: number };
  return maybe.code === '23505' || maybe.status === 409;
}

/**
 * Escapes `%`, `_`, and `\` for literal use inside ILIKE patterns, or safely wraps PostgREST OR filter terms.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function quotePostgrestFilterVal(value: string): string {
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}"`;
}

export const CATEGORY_ALIASES: Record<string, string> = {
  impurities: 'api-impurity-standards',
  'api-impurities': 'api-impurity-standards',
  apis: 'api-impurity-standards',
  pharmaceuticals: 'api-impurity-standards',
  'specialty-chemicals': 'speciality-chemicals',
  intermediates: 'building-blocks',
  reagents: 'peptides',
  'peptide-coupling-reagents': 'peptides',
  'custom-synthesis': 'cdmo',
};

export function resolveMainCategorySlug(slug: string): string {
  const clean = slug.trim().toLowerCase();
  return CATEGORY_ALIASES[clean] || slug.trim();
}

export function getAuthSecret(): string | undefined {
  return process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
}

/**
 * Extracts folder + public_id from a Cloudinary upload URL (supports dots in filename).
 */
export function extractCloudinaryPublicId(imageUrl: string, fallbackFolder = ''): string | null {
  if (!imageUrl || !imageUrl.includes('res.cloudinary.com')) return null;
  try {
    const pathname = new URL(imageUrl).pathname;
    const uploadMarker = '/upload/';
    const idx = pathname.indexOf(uploadMarker);
    if (idx !== -1) {
      let rest = pathname.slice(idx + uploadMarker.length);
      rest = rest.replace(/^v\d+\//, '');
      const lastDot = rest.lastIndexOf('.');
      if (lastDot > rest.lastIndexOf('/')) {
        rest = rest.slice(0, lastDot);
      }
      if (rest) return rest;
    }
  } catch {
    // Fallback below
  }
  const filePart = imageUrl.split('/').pop() || '';
  const lastDot = filePart.lastIndexOf('.');
  const base = lastDot > 0 ? filePart.slice(0, lastDot) : filePart;
  if (!base) return null;
  return fallbackFolder ? `${fallbackFolder}/${base}` : base;
}

/**
 * Generates a unique product slug (falls back to appending catNumber or id suffix on collision).
 */
export async function resolveUniqueProductSlug(
  baseSlug: string,
  catNumber = '',
  excludeId = ''
): Promise<string> {
  const db = getAsunaAdmin();
  const cleanBase = baseSlug || `product-${Date.now()}`;

  let q1 = db.from('products').select('id').eq('slug', cleanBase).limit(1);
  if (excludeId) q1 = q1.neq('id', excludeId);
  const { data: existing, error: err1 } = await q1;
  if (err1) throw err1;
  if (!existing || existing.length === 0) return cleanBase;

  const catSuffix = catNumber
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (catSuffix) {
    const candidate = `${cleanBase}-${catSuffix}`;
    let q2 = db.from('products').select('id').eq('slug', candidate).limit(1);
    if (excludeId) q2 = q2.neq('id', excludeId);
    const { data: existingCat, error: err2 } = await q2;
    if (err2) throw err2;
    if (!existingCat || existingCat.length === 0) return candidate;
  }

  return `${cleanBase}-${newId().slice(0, 6)}`;
}
