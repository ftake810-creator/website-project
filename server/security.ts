import crypto from 'node:crypto';
import type {Request, Response, NextFunction} from 'express';
import type {SafeUser, UserDoc} from './types.ts';

export const PRIMARY_ADMIN_PHONE = normalizePhone(
  process.env.PRIMARY_ADMIN_PHONE || '01727936180'
);

export function normalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return '0' + digits.slice(3);
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return digits;
  }
  return digits.replace(/\D/g, '');
}

export function isValidPhone(raw: string): boolean {
  const normalized = normalizePhone(raw);
  return /^\d{10,15}$/.test(normalized);
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(raw || '').trim().toLowerCase());
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeUrl(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  if (value.startsWith('/api/uploads/') || value.startsWith('/src/assets/')) {
    return value.slice(0, 500);
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 1000);
    }
    return '';
  } catch {
    return '';
  }
}

export function hashPassword(password: string): {hash: string; salt: string} {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return {hash, salt};
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashSecret(value: string, salt?: string): {hash: string; salt: string} {
  const actualSalt = salt || crypto.randomBytes(12).toString('hex');
  const hash = crypto
    .createHmac('sha256', actualSalt)
    .update(value)
    .digest('hex');
  return {hash, salt: actualSalt};
}

export function verifySecret(value: string, salt: string, storedHash: string): boolean {
  try {
    const derived = Buffer.from(hashSecret(value, salt).hash, 'hex');
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function hashIp(ip: string): string {
  return sha256(`pompom-ip:${ip}`).slice(0, 16);
}

export function toSafeUser(user: UserDoc): SafeUser {
  return {
    id: user.id,
    userCode: user.userCode,
    name: user.name,
    username: user.username,
    email: user.email,
    phone: user.phone,
    phoneVerified: user.phoneVerified,
    emailVerified: user.emailVerified,
    verificationStatus: user.verificationStatus,
    role: user.role,
    status: user.status,
    isGuest: Boolean(user.isGuest),
    membershipTier: user.membershipTier || 'FREE',
    membershipExpiresAt: user.membershipExpiresAt || null,
    avatarUrl: user.avatarUrl,
    contactInfo: user.contactInfo,
    bio: user.bio,
    referralCode: user.referralCode,
    referredBy: user.referredBy,
    ageVerified18Plus: user.ageVerified18Plus,
    isPrimaryAdmin: user.isPrimaryAdmin,
    loginHistory: (user.loginHistory || []).slice(0, 15),
    watchHistory: (user.watchHistory || []).slice(0, 30),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function createRateLimiter(options: {windowMs: number; max: number; message?: string}) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${req.ip || req.socket.remoteAddress || 'unknown'}:${req.baseUrl}`;
    const timestamps = (hits.get(key) || []).filter((t) => now - t < options.windowMs);
    if (timestamps.length >= options.max) {
      res.status(429).json({
        error: options.message || 'Too many requests. Please try again shortly.',
      });
      return;
    }
    timestamps.push(now);
    hits.set(key, timestamps);

    if (hits.size > 5000) {
      for (const [k, list] of hits.entries()) {
        const fresh = list.filter((t) => now - t < options.windowMs);
        if (fresh.length === 0) hits.delete(k);
        else hits.set(k, fresh);
      }
    }
    next();
  };
}

export function isSecureRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return Boolean(req.secure);
}
