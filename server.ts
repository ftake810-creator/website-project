import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type {Request, Response, NextFunction} from 'express';
import {
  UPLOADS_DIR,
  applyLedgerTransaction,
  createId,
  generateReferralCode,
  generateUserCode,
  getOrCreateWallet,
  loadDb,
  pushAdminLog,
  pushNotification,
  roundMoney,
  withDbTransaction,
} from './server/db.ts';
import {
  PRIMARY_ADMIN_PHONE,
  createRateLimiter,
  generateSixDigitCode,
  generateToken,
  hashIp,
  hashPassword,
  hashSecret,
  isSecureRequest,
  isValidEmail,
  isValidPhone,
  normalizePhone,
  parseCookies,
  sanitizeText,
  sanitizeUrl,
  sha256,
  toSafeUser,
  verifyPassword,
  verifySecret,
} from './server/security.ts';
import {createStreamRouter} from './server/streamRoutes.ts';
import {createMultipartRouter} from './server/multipartRoutes.ts';
import type {DepositMethodConfig, UserDoc, UserRole} from './server/types.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'pompom_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 5 * 60 * 1000;

interface AuthedRequest extends Request {
  authUser?: UserDoc;
  authTokenHash?: string;
}

const app = express();
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({limit: '5mb'}));

// Rate limiters
const generalLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 200,
  message: 'Too many requests. Please slow down.',
});
const authLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please wait a few minutes.',
});
const otpLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 12,
  message: 'Too many verification code requests. Please wait a few minutes.',
});

app.use('/api', generalLimiter);

app.get('/api/health', (_req, res) => {
  res.json({status: 'ok', uptime: Math.round(process.uptime())});
});

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractToken(req: Request): {token: string | null; source: 'bearer' | 'cookie' | null} {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return {token, source: 'bearer'};
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return {token: cookies[SESSION_COOKIE_NAME], source: 'cookie'};
  }
  return {token: null, source: null};
}

function csrfCheckIfCookie(req: Request, res: Response, source: 'bearer' | 'cookie' | null): boolean {
  if (source !== 'cookie') return true;
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  const xrw = req.headers['x-requested-with'];
  if (xrw === 'POMPOM') return true;
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (typeof origin === 'string' && typeof host === 'string') {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) return true;
    } catch {
      // fall through to deny
    }
  }
  res.status(403).json({error: 'Invalid request origin.'});
  return false;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const {token, source} = extractToken(req);
  if (!token) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  if (!csrfCheckIfCookie(req, res, source)) return;

  const tokenHash = sha256(token);
  const db = loadDb();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
    res.status(401).json({error: 'Session expired. Please sign in again.'});
    return;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    res.status(401).json({error: 'Account not found.'});
    return;
  }
  if (user.status === 'BANNED') {
    res.status(403).json({error: 'This account has been banned by administration.'});
    return;
  }
  if (user.status === 'SUSPENDED') {
    res.status(403).json({error: 'This account is currently suspended. Contact support.'});
    return;
  }

  req.authUser = user;
  req.authTokenHash = tokenHash;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    const user = req.authUser!;
    if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
      res.status(403).json({error: 'Administrator privileges required.'});
      return;
    }
    next();
  });
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    const user = req.authUser!;
    if (user.role !== 'SUPER_ADMIN') {
      res.status(403).json({error: 'Super Admin privileges required.'});
      return;
    }
    next();
  });
}

function getBadgeForUser(user: UserDoc): {title: string; subtitle: string} | null {
  if (user.role === 'SUPER_ADMIN' && normalizePhone(user.phone) === PRIMARY_ADMIN_PHONE) {
    return {title: '👑 SUPER ADMIN', subtitle: 'POM POM GROUP'};
  }
  if (user.role === 'SUPER_ADMIN') {
    return {title: '👑 SUPER ADMIN', subtitle: 'POM POM GROUP'};
  }
  if (user.role === 'ADMIN') {
    return {title: 'ADMIN', subtitle: 'POM POM GROUP'};
  }
  return null;
}

// ---------- PUBLIC SETTINGS ----------

app.get('/api/public/settings', (_req, res) => {
  const db = loadDb();
  const s = db.app_settings;
  res.json({
    appName: s.appName,
    currencySymbol: s.currencySymbol,
    currencyCode: s.currencyCode,
    referralBonusAmount: s.referralBonusAmount,
    minDeposit: s.minDeposit,
    minWithdrawal: s.minWithdrawal,
    depositMethods: s.depositMethods,
    supportContact: s.supportContact,
    announcementsBanner: s.announcementsBanner,
    ageGateEnabled: s.ageGateEnabled,
    registrationOpen: s.registrationOpen,
    maintenanceMode: s.maintenanceMode,
    primaryAdminClaimed: db.users.some(
      (u) => normalizePhone(u.phone) === PRIMARY_ADMIN_PHONE && u.phoneVerified
    ),
    stats: {
      totalMembers: db.users.length,
      publishedVideos: db.videos.filter((v) => v.status === 'PUBLISHED').length,
      activeTasks: db.tasks.filter((t) => t.status === 'ACTIVE').length,
      publishedPosts: db.posts.filter((p) => p.status === 'PUBLISHED').length,
    },
  });
});

// ---------- SAFE FILE UPLOAD ----------

function detectImageMagic(buf: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

app.post('/api/upload', requireAuth, (req: AuthedRequest, res) => {
  try {
    const dataUrl = String(req.body?.dataUrl || '');
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({error: 'Only PNG, JPEG, or WebP images are allowed.'});
      return;
    }
    const base64Data = match[2];
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > 3 * 1024 * 1024) {
      res.status(400).json({error: 'Image size must be 3 MB or less.'});
      return;
    }
    const ext = detectImageMagic(buffer);
    if (!ext) {
      res.status(400).json({error: 'Uploaded file is not a valid image.'});
      return;
    }
    const filename = `${createId('img')}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({error: 'Invalid upload path.'});
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({url: `/api/uploads/${filename}`});
  } catch {
    res.status(500).json({error: 'Failed to save uploaded image.'});
  }
});

app.get('/api/uploads/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^img_[a-f0-9]{16}\.(png|jpg|webp)$/.test(filename)) {
    res.status(404).json({error: 'Not found.'});
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({error: 'Not found.'});
    return;
  }
  const ext = path.extname(resolved).slice(1);
  res.setHeader('Content-Type', ext === 'jpg' ? 'image/jpeg' : `image/${ext}`);
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(resolved).pipe(res);
});

// ---------- AUTH ROUTES ----------

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const name = sanitizeText(req.body?.name, 80);
    const usernameRaw = sanitizeText(req.body?.username, 32).toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const phone = normalizePhone(String(req.body?.phone || ''));
    const password = String(req.body?.password || '');
    const referralCodeInput = sanitizeText(req.body?.referralCode, 24).toUpperCase();
    const ageVerified18Plus = Boolean(req.body?.ageVerified18Plus);

    if (!ageVerified18Plus) {
      res.status(400).json({error: 'You must confirm you are 18 years or older to join.'});
      return;
    }
    if (name.length < 2) {
      res.status(400).json({error: 'Please enter your full name.'});
      return;
    }
    if (usernameRaw.length < 3) {
      res.status(400).json({error: 'Username must be at least 3 characters (letters, numbers, . _ -).'});
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({error: 'Please enter a valid email address.'});
      return;
    }
    if (!isValidPhone(phone)) {
      res.status(400).json({error: 'Please enter a valid phone number.'});
      return;
    }
    if (password.length < 8) {
      res.status(400).json({error: 'Password must be at least 8 characters.'});
      return;
    }

    const ipHash = hashIp(req.ip || req.socket.remoteAddress || 'unknown');
    const userAgent = sanitizeText(req.headers['user-agent'] || 'Unknown device', 160);

    const outcome = await withDbTransaction((db) => {
      if (!db.app_settings.registrationOpen) {
        return {error: 'New registrations are currently closed.', status: 403 as const};
      }
      if (db.users.some((u) => u.email === email)) {
        return {error: 'An account with this email already exists.', status: 409 as const};
      }
      if (db.users.some((u) => u.username === usernameRaw)) {
        return {error: 'That username is already taken.', status: 409 as const};
      }
      if (db.users.some((u) => normalizePhone(u.phone) === phone)) {
        if (phone === PRIMARY_ADMIN_PHONE) {
          return {
            error: 'This protected phone number is already registered to another account.',
            status: 409 as const,
          };
        }
        return {error: 'An account with this phone number already exists.', status: 409 as const};
      }

      const now = new Date().toISOString();
      const {hash, salt} = hashPassword(password);
      const userId = createId('usr');
      const userCode = generateUserCode(db);
      const ownReferralCode = generateReferralCode(db);

      let referrer = referralCodeInput
        ? db.users.find((u) => u.referralCode === referralCodeInput && u.id !== userId)
        : undefined;

      const user: UserDoc = {
        id: userId,
        userCode,
        name,
        username: usernameRaw,
        email,
        phone,
        passwordHash: hash,
        passwordSalt: salt,
        phoneVerified: false,
        emailVerified: false,
        verificationStatus: 'UNVERIFIED',
        role: 'USER',
        status: 'ACTIVE',
        isGuest: false,
        membershipTier: 'MEMBER',
        membershipExpiresAt: null,
        avatarUrl: '',
        contactInfo: phone,
        bio: '',
        referralCode: ownReferralCode,
        referredBy: referrer ? referrer.id : null,
        ageVerified18Plus: true,
        isPrimaryAdmin: false,
        loginHistory: [{at: now, ipHash, userAgent}],
        watchHistory: [],
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      };

      db.users.unshift(user);
      const wallet = getOrCreateWallet(db, userId);

      // Process referral safely (block duplicates & same-IP farming)
      if (referrer) {
        const duplicateIp = db.referrals.some(
          (r) => r.referrerId === referrer!.id && r.ipHash === ipHash
        );
        const alreadyReferred = db.referrals.some((r) => r.referredUserId === userId);
        const bonusAmount = roundMoney(Number(db.app_settings.referralBonusAmount) || 0);

        if (!alreadyReferred && referrer.id !== userId && referrer.status === 'ACTIVE') {
          const flagged = duplicateIp;
          db.referrals.unshift({
            id: createId('ref'),
            referrerId: referrer.id,
            referrerCode: referrer.referralCode,
            referredUserId: userId,
            referredUserName: user.name,
            referredUserCode: user.userCode,
            bonusAmount: flagged ? 0 : bonusAmount,
            status: flagged ? 'FLAGGED' : bonusAmount > 0 ? 'CREDITED' : 'PENDING',
            ipHash,
            createdAt: now,
          });

          if (!flagged && bonusAmount > 0) {
            applyLedgerTransaction(db, {
              userId: referrer.id,
              type: 'REFERRAL_BONUS',
              direction: 'CREDIT',
              amount: bonusAmount,
              description: `Referral bonus for inviting ${user.name} (${user.userCode})`,
              referenceId: userId,
              performedBy: 'SYSTEM',
            });
            pushNotification(db, {
              userId: referrer.id,
              type: 'REFERRAL',
              title: 'Referral bonus credited',
              message: `${user.name} joined using your referral link. ${db.app_settings.currencySymbol}${bonusAmount.toFixed(2)} has been credited to your wallet.`,
              linkTab: 'referrals',
            });
          } else if (flagged) {
            pushNotification(db, {
              userId: referrer.id,
              type: 'REFERRAL',
              title: 'Referral held for review',
              message: `A referral from ${user.name} was flagged for duplicate network review before bonus credit.`,
              linkTab: 'referrals',
            });
          }
        }
      }

      pushNotification(db, {
        userId,
        type: 'SYSTEM',
        title: 'Welcome to POM POM GROUP',
        message:
          phone === PRIMARY_ADMIN_PHONE
            ? 'Verify your phone number in Account settings to activate your Primary Super Admin role.'
            : `Your member ID is ${userCode}. Verify your phone number to unlock full account verification.`,
        linkTab: 'profile',
      });

      const token = generateToken(32);
      db.sessions.push({
        tokenHash: sha256(token),
        userId,
        createdAt: now,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
        userAgent,
      });

      return {user, wallet, token};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }

    setSessionCookie(req, res, outcome.token);
    res.status(201).json({
      token: outcome.token,
      user: toSafeUser(outcome.user),
      badge: getBadgeForUser(outcome.user),
      wallet: outcome.wallet,
      isPrimaryAdminCandidate: normalizePhone(outcome.user.phone) === PRIMARY_ADMIN_PHONE && !outcome.user.phoneVerified,
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({error: 'Unable to complete registration.'});
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const identifier = sanitizeText(req.body?.identifier || req.body?.email || '', 120).toLowerCase();
    const password = String(req.body?.password || '');
    if (!identifier || !password) {
      res.status(400).json({error: 'Enter your email or phone and password.'});
      return;
    }

    const ipHash = hashIp(req.ip || req.socket.remoteAddress || 'unknown');
    const userAgent = sanitizeText(req.headers['user-agent'] || 'Unknown device', 160);
    const maybePhone = normalizePhone(identifier);

    const outcome = await withDbTransaction((db) => {
      const user = db.users.find(
        (u) => u.email === identifier || (maybePhone.length >= 10 && normalizePhone(u.phone) === maybePhone)
      );
      if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
        return {error: 'Invalid credentials. Check your email/phone and password.', status: 401 as const};
      }
      if (user.status === 'BANNED') {
        return {error: 'This account has been banned.', status: 403 as const};
      }
      if (user.status === 'SUSPENDED') {
        return {error: 'This account is suspended. Please contact support.', status: 403 as const};
      }

      const now = new Date().toISOString();
      user.lastLoginAt = now;
      user.updatedAt = now;
      user.loginHistory = [{at: now, ipHash, userAgent}, ...(user.loginHistory || [])].slice(0, 20);

      // prune expired sessions
      db.sessions = db.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
      const token = generateToken(32);
      db.sessions.push({
        tokenHash: sha256(token),
        userId: user.id,
        createdAt: now,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
        userAgent,
      });

      const wallet = getOrCreateWallet(db, user.id);
      return {user, wallet, token};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }

    setSessionCookie(req, res, outcome.token);
    res.json({
      token: outcome.token,
      user: toSafeUser(outcome.user),
      badge: getBadgeForUser(outcome.user),
      wallet: outcome.wallet,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({error: 'Unable to sign in.'});
  }
});

app.post('/api/auth/logout', async (req: AuthedRequest, res) => {
  const {token} = extractToken(req);
  if (token) {
    const tokenHash = sha256(token);
    await withDbTransaction((db) => {
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    });
  }
  clearSessionCookie(req, res);
  res.json({ok: true});
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const wallet = db.wallets.find((w) => w.userId === user.id) || {
    userId: user.id,
    balance: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    totalEarnedTasks: 0,
    totalEarnedReferrals: 0,
    updatedAt: user.createdAt,
  };
  const unreadCount = db.notifications.filter(
    (n) => (n.userId === user.id || n.userId === 'ALL') && !n.readBy.includes(user.id)
  ).length;

  res.json({
    user: toSafeUser(user),
    badge: getBadgeForUser(user),
    wallet,
    unreadCount,
  });
});

app.post('/api/auth/send-otp', requireAuth, otpLimiter, async (req: AuthedRequest, res) => {
  try {
    const user = req.authUser!;
    const requestedPhone = req.body?.phone ? normalizePhone(String(req.body.phone)) : normalizePhone(user.phone);
    if (!isValidPhone(requestedPhone)) {
      res.status(400).json({error: 'Enter a valid phone number.'});
      return;
    }

    const code = generateSixDigitCode();
    const {hash, salt} = hashSecret(code);

    const outcome = await withDbTransaction((db) => {
      const targetUser = db.users.find((u) => u.id === user.id);
      if (!targetUser) return {error: 'Account not found.', status: 404 as const};

      // Strictly prevent claiming another user's phone or primary admin phone
      const takenByOther = db.users.some(
        (u) => u.id !== user.id && normalizePhone(u.phone) === requestedPhone
      );
      if (takenByOther) {
        return {
          error:
            requestedPhone === PRIMARY_ADMIN_PHONE
              ? 'Primary Admin phone number is locked to its registered owner.'
              : 'This phone number is already associated with another account.',
          status: 409 as const,
        };
      }

      targetUser.phone = requestedPhone;
      targetUser.updatedAt = new Date().toISOString();

      // invalidate previous OTPs for this user
      db.otp_codes = db.otp_codes.filter((o) => o.userId !== user.id && !o.used);
      db.otp_codes.push({
        id: createId('otp'),
        userId: user.id,
        phone: requestedPhone,
        codeHash: hash,
        salt,
        attempts: 0,
        expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(),
        used: false,
        createdAt: new Date().toISOString(),
      });

      return {phone: requestedPhone};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }

    const smsConfigured = Boolean(process.env.SMS_API_KEY && process.env.SMS_API_KEY.trim());
    // When SMS provider is not configured in preview/dev, expose code strictly for verification testing
    res.json({
      sent: true,
      phone: outcome.phone,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      deliveryMode: smsConfigured ? 'sms' : 'preview',
      ...(smsConfigured ? {} : {previewCode: code}),
      message: smsConfigured
        ? `Verification code sent to ${outcome.phone}.`
        : `SMS gateway is not configured in this environment. Use verification code ${code} to complete phone verification.`,
    });
  } catch (err) {
    console.error('OTP send error:', err);
    res.status(500).json({error: 'Unable to send verification code.'});
  }
});

app.post('/api/auth/verify-phone', requireAuth, otpLimiter, async (req: AuthedRequest, res) => {
  try {
    const user = req.authUser!;
    const code = sanitizeText(req.body?.code, 10).replace(/\D/g, '');
    if (code.length !== 6) {
      res.status(400).json({error: 'Enter the 6-digit verification code.'});
      return;
    }

    const outcome = await withDbTransaction((db) => {
      const targetUser = db.users.find((u) => u.id === user.id);
      if (!targetUser) return {error: 'Account not found.', status: 404 as const};

      const otp = db.otp_codes.find((o) => o.userId === user.id && !o.used);
      if (!otp) {
        return {error: 'No active verification code found. Request a new code.', status: 400 as const};
      }
      if (new Date(otp.expiresAt).getTime() < Date.now()) {
        otp.used = true;
        return {error: 'Verification code expired. Request a new code.', status: 400 as const};
      }
      if (otp.attempts >= 5) {
        otp.used = true;
        return {error: 'Too many invalid attempts. Request a new code.', status: 429 as const};
      }

      otp.attempts += 1;
      if (!verifySecret(code, otp.salt, otp.codeHash)) {
        return {error: 'Invalid verification code.', status: 400 as const};
      }

      const verifiedPhone = normalizePhone(otp.phone);
      const duplicateOwner = db.users.some(
        (u) => u.id !== targetUser.id && normalizePhone(u.phone) === verifiedPhone && u.phoneVerified
      );
      if (duplicateOwner) {
        return {error: 'This phone number is already verified by another account.', status: 409 as const};
      }

      otp.used = true;
      targetUser.phone = verifiedPhone;
      targetUser.phoneVerified = true;
      targetUser.verificationStatus = 'VERIFIED';
      targetUser.updatedAt = new Date().toISOString();

      let promotedToSuperAdmin = false;
      if (verifiedPhone === PRIMARY_ADMIN_PHONE) {
        // Ensure no other user holds primary admin claim
        const existingPrimary = db.admins.find((a) => a.phone === PRIMARY_ADMIN_PHONE);
        if (!existingPrimary || existingPrimary.userId === targetUser.id) {
          targetUser.role = 'SUPER_ADMIN';
          targetUser.isPrimaryAdmin = true;
          promotedToSuperAdmin = true;
          if (!existingPrimary) {
            db.admins.unshift({
              id: createId('adm'),
              userId: targetUser.id,
              phone: PRIMARY_ADMIN_PHONE,
              email: targetUser.email,
              role: 'SUPER_ADMIN',
              badgeTitle: '👑 SUPER ADMIN',
              badgeSubtitle: 'POM POM GROUP',
              assignedBy: 'SYSTEM_PHONE_VERIFICATION',
              createdAt: new Date().toISOString(),
            });
          }
          pushAdminLog(
            db,
            targetUser,
            'PRIMARY_ADMIN_ACTIVATED',
            'USER',
            targetUser.id,
            `Verified designated Primary Admin phone (${PRIMARY_ADMIN_PHONE}) and granted SUPER_ADMIN role.`
          );
          pushNotification(db, {
            userId: targetUser.id,
            type: 'SYSTEM',
            title: '👑 SUPER ADMIN Activated',
            message: 'Primary Admin privileges for POM POM GROUP have been assigned to your verified account.',
            linkTab: 'admin',
          });
        }
      } else {
        pushNotification(db, {
          userId: targetUser.id,
          type: 'SYSTEM',
          title: 'Phone number verified',
          message: `Your phone number (${verifiedPhone}) has been verified successfully.`,
          linkTab: 'profile',
        });
      }

      return {user: targetUser, promotedToSuperAdmin};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }

    res.json({
      verified: true,
      promotedToSuperAdmin: outcome.promotedToSuperAdmin,
      user: toSafeUser(outcome.user),
      badge: getBadgeForUser(outcome.user),
    });
  } catch (err) {
    console.error('Verify phone error:', err);
    res.status(500).json({error: 'Unable to verify phone number.'});
  }
});

app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  if (!isValidEmail(email)) {
    res.status(400).json({error: 'Enter a valid email address.'});
    return;
  }
  const code = generateSixDigitCode();
  const {hash, salt} = hashSecret(code);
  let matched = false;

  await withDbTransaction((db) => {
    const user = db.users.find((u) => u.email === email);
    if (!user) return;
    matched = true;
    db.password_resets = db.password_resets.filter((r) => r.userId !== user.id);
    db.password_resets.push({
      id: createId('rst'),
      userId: user.id,
      email,
      codeHash: hash,
      salt,
      attempts: 0,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      used: false,
      createdAt: new Date().toISOString(),
    });
  });

  const smsConfigured = Boolean(process.env.SMS_API_KEY && process.env.SMS_API_KEY.trim());
  res.json({
    sent: true,
    message: 'If an account matches that email, a password reset code has been generated.',
    ...(!smsConfigured && matched ? {previewCode: code} : {}),
  });
});

app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const code = sanitizeText(req.body?.code, 10).replace(/\D/g, '');
  const newPassword = String(req.body?.newPassword || '');

  if (!isValidEmail(email) || code.length !== 6 || newPassword.length < 8) {
    res.status(400).json({error: 'Provide a valid email, 6-digit code, and password (8+ chars).'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const reset = db.password_resets.find((r) => r.email === email && !r.used);
    if (!reset || new Date(reset.expiresAt).getTime() < Date.now()) {
      return {error: 'Invalid or expired reset code.', status: 400 as const};
    }
    if (reset.attempts >= 5) {
      reset.used = true;
      return {error: 'Too many attempts. Request a new reset code.', status: 429 as const};
    }
    reset.attempts += 1;
    if (!verifySecret(code, reset.salt, reset.codeHash)) {
      return {error: 'Incorrect reset code.', status: 400 as const};
    }
    const user = db.users.find((u) => u.id === reset.userId);
    if (!user) return {error: 'Account not found.', status: 404 as const};

    const {hash, salt} = hashPassword(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    user.updatedAt = new Date().toISOString();
    reset.used = true;
    // Invalidate existing sessions after password reset
    db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    return {ok: true};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json({ok: true, message: 'Password updated. Please sign in with your new password.'});
});

// ---------- PROFILE ----------

app.patch('/api/profile', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const outcome = await withDbTransaction((db) => {
    const target = db.users.find((u) => u.id === user.id);
    if (!target) return {error: 'Account not found.', status: 404 as const};

    if (req.body?.name !== undefined) {
      const name = sanitizeText(req.body.name, 80);
      if (name.length < 2) return {error: 'Name must be at least 2 characters.', status: 400 as const};
      target.name = name;
    }
    if (req.body?.username !== undefined) {
      const username = sanitizeText(req.body.username, 32).toLowerCase().replace(/[^a-z0-9._-]/g, '');
      if (username.length < 3) return {error: 'Username must be at least 3 characters.', status: 400 as const};
      if (db.users.some((u) => u.id !== target.id && u.username === username)) {
        return {error: 'Username is already taken.', status: 409 as const};
      }
      target.username = username;
    }
    if (req.body?.contactInfo !== undefined) {
      target.contactInfo = sanitizeText(req.body.contactInfo, 120);
    }
    if (req.body?.bio !== undefined) {
      target.bio = sanitizeText(req.body.bio, 260);
    }
    if (req.body?.avatarUrl !== undefined) {
      target.avatarUrl = sanitizeUrl(req.body.avatarUrl);
    }
    target.updatedAt = new Date().toISOString();
    return {user: target};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json({user: toSafeUser(outcome.user), badge: getBadgeForUser(outcome.user)});
});

app.post('/api/profile/change-password', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 8) {
    res.status(400).json({error: 'New password must be at least 8 characters.'});
    return;
  }
  const outcome = await withDbTransaction((db) => {
    const target = db.users.find((u) => u.id === user.id);
    if (!target) return {error: 'Account not found.', status: 404 as const};
    if (!verifyPassword(currentPassword, target.passwordSalt, target.passwordHash)) {
      return {error: 'Current password is incorrect.', status: 400 as const};
    }
    const {hash, salt} = hashPassword(newPassword);
    target.passwordHash = hash;
    target.passwordSalt = salt;
    target.updatedAt = new Date().toISOString();
    return {ok: true};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json({ok: true});
});

// ---------- USER DASHBOARD ----------

app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const wallet = db.wallets.find((w) => w.userId === user.id) || {
    userId: user.id,
    balance: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    totalEarnedTasks: 0,
    totalEarnedReferrals: 0,
    updatedAt: user.createdAt,
  };

  const userSubs = db.task_submissions.filter((s) => s.userId === user.id);
  const completedTasksCount = userSubs.filter((s) => s.status === 'APPROVED').length;
  const pendingTasksCount = userSubs.filter((s) => s.status === 'PENDING').length;

  const availableTasks = db.tasks
    .filter((t) => t.status === 'ACTIVE')
    .slice(0, 6)
    .map((t) => ({
      ...t,
      mySubmission: userSubs.find((s) => s.taskId === t.id) || null,
    }));

  const latestVideos = db.videos
    .filter((v) => v.status === 'PUBLISHED')
    .slice(0, 6);

  const latestPosts = db.posts
    .filter((p) => p.status === 'PUBLISHED')
    .slice(0, 6)
    .map((p) => ({
      ...p,
      likesCount: p.likes.length,
      likedByMe: p.likes.includes(user.id),
    }));

  const notifications = db.notifications
    .filter((n) => n.userId === user.id || n.userId === 'ALL')
    .slice(0, 12)
    .map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      linkTab: n.linkTab,
      read: n.readBy.includes(user.id),
      createdAt: n.createdAt,
    }));

  const referralCount = db.referrals.filter((r) => r.referrerId === user.id).length;

  res.json({
    user: toSafeUser(user),
    badge: getBadgeForUser(user),
    wallet,
    completedTasksCount,
    pendingTasksCount,
    availableTasksCount: db.tasks.filter((t) => t.status === 'ACTIVE').length,
    referralCount,
    availableTasks,
    latestVideos,
    latestPosts,
    notifications,
  });
});

// ---------- TASKS ----------

app.get('/api/tasks', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const userSubs = db.task_submissions.filter((s) => s.userId === user.id);
  const tasks = db.tasks
    .filter((t) => t.status === 'ACTIVE' || userSubs.some((s) => s.taskId === t.id))
    .map((t) => ({
      ...t,
      mySubmission: userSubs.find((s) => s.taskId === t.id) || null,
    }));
  res.json({tasks, submissions: userSubs});
});

app.post('/api/tasks/:id/submit', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const taskId = String(req.params.id);
  const proofText = sanitizeText(req.body?.proofText, 1000);
  const proofImageUrl = sanitizeUrl(req.body?.proofImageUrl);

  if (proofText.length < 5 && !proofImageUrl) {
    res.status(400).json({error: 'Provide completion proof details or upload a proof screenshot.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) return {error: 'Task not found.', status: 404 as const};
    if (task.status !== 'ACTIVE') return {error: 'This task is no longer accepting submissions.', status: 400 as const};
    if (task.deadline && new Date(task.deadline).getTime() < Date.now()) {
      return {error: 'This task deadline has passed.', status: 400 as const};
    }
    if (task.maxCompletions > 0 && task.completedCount >= task.maxCompletions) {
      return {error: 'Maximum completions reached for this task.', status: 400 as const};
    }
    const existing = db.task_submissions.find((s) => s.taskId === taskId && s.userId === user.id);
    if (existing) {
      return {
        error: `You already submitted proof for this task (Status: ${existing.status}). Duplicate claims are blocked.`,
        status: 409 as const,
      };
    }

    const sub = {
      id: createId('sub'),
      taskId: task.id,
      taskTitle: task.title,
      rewardAmount: task.rewardAmount,
      userId: user.id,
      userName: user.name,
      userCode: user.userCode,
      proofText,
      proofImageUrl,
      status: 'PENDING' as const,
      reviewedBy: null,
      reviewNote: '',
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };
    db.task_submissions.unshift(sub);
    return {submission: sub};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.status(201).json(outcome);
});

// ---------- VIDEOS ----------

app.get('/api/videos', requireAuth, (req: AuthedRequest, res) => {
  const category = sanitizeText(req.query.category, 60);
  const db = loadDb();
  let videos = db.videos.filter((v) => v.status === 'PUBLISHED');
  if (category && category !== 'All') {
    videos = videos.filter((v) => v.category === category);
  }
  const categories = Array.from(
    new Set(db.videos.filter((v) => v.status === 'PUBLISHED').map((v) => v.category).filter(Boolean))
  );
  res.json({videos, categories});
});

app.post('/api/videos/:id/view', requireAuth, async (req, res) => {
  const id = String(req.params.id);
  await withDbTransaction((db) => {
    const video = db.videos.find((v) => v.id === id && v.status === 'PUBLISHED');
    if (video) video.views += 1;
  });
  res.json({ok: true});
});

// ---------- POSTS & COMMENTS ----------

app.get('/api/posts', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const typeFilter = sanitizeText(req.query.type, 30);
  const db = loadDb();
  let posts = db.posts.filter((p) => p.status === 'PUBLISHED');
  if (typeFilter === 'ANNOUNCEMENT' || typeFilter === 'POST') {
    posts = posts.filter((p) => p.type === typeFilter);
  }
  res.json({
    posts: posts.map((p) => ({
      ...p,
      likesCount: p.likes.length,
      likedByMe: p.likes.includes(user.id),
    })),
  });
});

app.post('/api/posts/:id/like', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const id = String(req.params.id);
  const outcome = await withDbTransaction((db) => {
    const post = db.posts.find((p) => p.id === id && p.status === 'PUBLISHED');
    if (!post) return {error: 'Post not found.', status: 404 as const};
    const idx = post.likes.indexOf(user.id);
    if (idx === -1) post.likes.push(user.id);
    else post.likes.splice(idx, 1);
    return {likesCount: post.likes.length, likedByMe: idx === -1};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.get('/api/posts/:id/comments', requireAuth, (req, res) => {
  const postId = String(req.params.id);
  const db = loadDb();
  const comments = db.comments.filter((c) => c.postId === postId);
  res.json({comments});
});

app.post('/api/posts/:id/comments', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const postId = String(req.params.id);
  const content = sanitizeText(req.body?.content, 800);
  if (!content) {
    res.status(400).json({error: 'Comment cannot be empty.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const post = db.posts.find((p) => p.id === postId && p.status === 'PUBLISHED');
    if (!post) return {error: 'Post not found.', status: 404 as const};
    const comment = {
      id: createId('cmt'),
      postId,
      videoId: null,
      parentId: null,
      userId: user.id,
      authorName: user.name,
      authorCode: user.userCode,
      authorAvatar: user.avatarUrl || '',
      authorRole: user.role,
      content,
      likes: [] as string[],
      createdAt: new Date().toISOString(),
    };
    db.comments.push(comment);
    post.commentsCount = db.comments.filter((c) => c.postId === postId).length;
    return {comment, commentsCount: post.commentsCount};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.status(201).json(outcome);
});

// ---------- REPORTS ----------

app.post('/api/reports', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const targetType = String(req.body?.targetType || 'POST');
  const targetId = sanitizeText(req.body?.targetId, 100);
  const reason = sanitizeText(req.body?.reason, 120);
  const details = sanitizeText(req.body?.details, 500);

  if (!['POST', 'COMMENT', 'VIDEO', 'USER'].includes(targetType) || !targetId || !reason) {
    res.status(400).json({error: 'Provide report target and reason.'});
    return;
  }

  const report = await withDbTransaction((db) => {
    const doc = {
      id: createId('rep'),
      reporterId: user.id,
      reporterName: user.name,
      reporterEmail: user.email || '',
      reportKind: 'INAPPROPRIATE' as const,
      targetType: targetType as 'POST' | 'COMMENT' | 'VIDEO' | 'USER',
      targetId,
      reason,
      details,
      ownershipStatement: '',
      status: 'OPEN' as const,
      reviewedBy: null,
      adminNote: '',
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };
    db.reports.unshift(doc);
    return doc;
  });

  res.status(201).json({report});
});

// ---------- REFERRALS ----------

app.get('/api/referrals', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const referrals = db.referrals.filter((r) => r.referrerId === user.id);
  const referralTransactions = db.transactions.filter(
    (t) => t.userId === user.id && t.type === 'REFERRAL_BONUS'
  );
  const wallet = db.wallets.find((w) => w.userId === user.id);
  res.json({
    referralCode: user.referralCode,
    referralBonusAmount: db.app_settings.referralBonusAmount,
    currencySymbol: db.app_settings.currencySymbol,
    totalEarnings: wallet?.totalEarnedReferrals || 0,
    referrals,
    transactions: referralTransactions,
  });
});

// ---------- WALLET ----------

app.get('/api/wallet', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const wallet = db.wallets.find((w) => w.userId === user.id) || {
    userId: user.id,
    balance: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    totalEarnedTasks: 0,
    totalEarnedReferrals: 0,
    updatedAt: user.createdAt,
  };
  const transactions = db.transactions.filter((t) => t.userId === user.id);
  const deposits = db.deposits.filter((d) => d.userId === user.id);
  const withdrawals = db.withdrawals.filter((w) => w.userId === user.id);
  const pendingWithdrawalHold = roundMoney(
    withdrawals.filter((w) => w.status === 'PENDING').reduce((sum, w) => sum + w.amount, 0)
  );
  res.json({
    wallet,
    availableForWithdrawal: Math.max(0, roundMoney(wallet.balance - pendingWithdrawalHold)),
    pendingWithdrawalHold,
    transactions,
    deposits,
    withdrawals,
    settings: {
      currencySymbol: db.app_settings.currencySymbol,
      minDeposit: db.app_settings.minDeposit,
      minWithdrawal: db.app_settings.minWithdrawal,
      depositMethods: db.app_settings.depositMethods,
    },
  });
});

app.post('/api/wallet/deposit', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const amount = roundMoney(Number(req.body?.amount));
  const method = sanitizeText(req.body?.method, 40);
  const senderNumber = sanitizeText(req.body?.senderNumber, 30);
  const txId = sanitizeText(req.body?.txId, 80).toUpperCase();
  const proofImageUrl = sanitizeUrl(req.body?.proofImageUrl);

  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({error: 'Enter a valid deposit amount.'});
    return;
  }
  if (!method || !senderNumber || txId.length < 4) {
    res.status(400).json({error: 'Provide payment method, sender number, and valid Transaction ID.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    if (amount < db.app_settings.minDeposit) {
      return {
        error: `Minimum deposit is ${db.app_settings.currencySymbol}${db.app_settings.minDeposit}.`,
        status: 400 as const,
      };
    }
    if (db.deposits.some((d) => d.txId === txId)) {
      return {error: 'This Transaction ID has already been submitted.', status: 409 as const};
    }
    const deposit = {
      id: createId('dep'),
      userId: user.id,
      userName: user.name,
      userCode: user.userCode,
      amount,
      method,
      senderNumber,
      txId,
      proofImageUrl,
      status: 'PENDING' as const,
      adminNote: '',
      reviewedBy: null,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };
    db.deposits.unshift(deposit);
    pushNotification(db, {
      userId: user.id,
      type: 'DEPOSIT',
      title: 'Deposit request submitted',
      message: `Your ${db.app_settings.currencySymbol}${amount.toFixed(2)} deposit via ${method} (TX: ${txId}) is pending admin approval.`,
      linkTab: 'wallet',
    });
    return {deposit};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.status(201).json(outcome);
});

app.post('/api/wallet/withdrawal', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const amount = roundMoney(Number(req.body?.amount));
  const method = sanitizeText(req.body?.method, 40);
  const accountNumber = sanitizeText(req.body?.accountNumber, 40);

  if (!Number.isFinite(amount) || amount <= 0 || !method || accountNumber.length < 6) {
    res.status(400).json({error: 'Enter valid withdrawal amount, method, and account number.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    if (amount < db.app_settings.minWithdrawal) {
      return {
        error: `Minimum withdrawal is ${db.app_settings.currencySymbol}${db.app_settings.minWithdrawal}.`,
        status: 400 as const,
      };
    }
    const wallet = getOrCreateWallet(db, user.id);
    const pendingTotal = db.withdrawals
      .filter((w) => w.userId === user.id && w.status === 'PENDING')
      .reduce((sum, w) => sum + w.amount, 0);
    const available = roundMoney(wallet.balance - pendingTotal);
    if (amount > available) {
      return {
        error: `Insufficient available balance (${db.app_settings.currencySymbol}${Math.max(0, available).toFixed(2)} available after pending requests).`,
        status: 400 as const,
      };
    }
    const withdrawal = {
      id: createId('wdr'),
      userId: user.id,
      userName: user.name,
      userCode: user.userCode,
      amount,
      method,
      accountNumber,
      status: 'PENDING' as const,
      adminNote: '',
      reviewedBy: null,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };
    db.withdrawals.unshift(withdrawal);
    pushNotification(db, {
      userId: user.id,
      type: 'WITHDRAWAL',
      title: 'Withdrawal request submitted',
      message: `Your withdrawal of ${db.app_settings.currencySymbol}${amount.toFixed(2)} to ${method} (${accountNumber}) is pending admin approval.`,
      linkTab: 'wallet',
    });
    return {withdrawal};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.status(201).json(outcome);
});

// ---------- NOTIFICATIONS ----------

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const notifications = db.notifications
    .filter((n) => n.userId === user.id || n.userId === 'ALL')
    .map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      linkTab: n.linkTab,
      read: n.readBy.includes(user.id),
      createdAt: n.createdAt,
    }));
  res.json({notifications});
});

app.post('/api/notifications/mark-read', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const notificationId = req.body?.id ? String(req.body.id) : null;
  await withDbTransaction((db) => {
    for (const n of db.notifications) {
      if (n.userId !== user.id && n.userId !== 'ALL') continue;
      if (notificationId && n.id !== notificationId) continue;
      if (!n.readBy.includes(user.id)) n.readBy.push(user.id);
    }
  });
  res.json({ok: true});
});

// ---------- ADMIN & SUPER ADMIN ROUTES ----------

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const db = loadDb();
  const totalWalletLiability = roundMoney(db.wallets.reduce((sum, w) => sum + w.balance, 0));
  const totalDepositsApproved = roundMoney(
    db.deposits.filter((d) => d.status === 'APPROVED').reduce((sum, d) => sum + d.amount, 0)
  );
  const totalWithdrawalsApproved = roundMoney(
    db.withdrawals.filter((w) => w.status === 'APPROVED').reduce((sum, w) => sum + w.amount, 0)
  );
  const totalTaskRewardsPaid = roundMoney(
    db.transactions.filter((t) => t.type === 'TASK_REWARD').reduce((sum, t) => sum + t.amount, 0)
  );
  const totalReferralPaid = roundMoney(
    db.transactions.filter((t) => t.type === 'REFERRAL_BONUS').reduce((sum, t) => sum + t.amount, 0)
  );

  res.json({
    metrics: {
      totalUsers: db.users.length,
      activeUsers: db.users.filter((u) => u.status === 'ACTIVE').length,
      verifiedUsers: db.users.filter((u) => u.phoneVerified).length,
      adminsCount: db.users.filter((u) => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN').length,
      pendingDeposits: db.deposits.filter((d) => d.status === 'PENDING').length,
      pendingWithdrawals: db.withdrawals.filter((w) => w.status === 'PENDING').length,
      pendingSubmissions: db.task_submissions.filter((s) => s.status === 'PENDING').length,
      openReports: db.reports.filter((r) => r.status === 'OPEN').length,
      totalTasks: db.tasks.length,
      totalVideos: db.videos.length,
      totalPosts: db.posts.length,
      totalReferrals: db.referrals.length,
      totalWalletLiability,
      totalDepositsApproved,
      totalWithdrawalsApproved,
      totalTaskRewardsPaid,
      totalReferralPaid,
    },
    recentLogs: db.admin_logs.slice(0, 12),
    currencySymbol: db.app_settings.currencySymbol,
  });
});

app.get('/api/admin/users', requireAdmin, (req, res) => {
  const q = sanitizeText(req.query.q, 100).toLowerCase();
  const db = loadDb();
  let users = db.users;
  if (q) {
    users = users.filter(
      (u) =>
        u.userCode.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
    );
  }
  res.json({
    users: users.map((u) => {
      const wallet = db.wallets.find((w) => w.userId === u.id);
      return {
        ...toSafeUser(u),
        badge: getBadgeForUser(u),
        balance: wallet?.balance || 0,
        totalDeposited: wallet?.totalDeposited || 0,
        totalWithdrawn: wallet?.totalWithdrawn || 0,
        totalEarnedTasks: wallet?.totalEarnedTasks || 0,
        totalEarnedReferrals: wallet?.totalEarnedReferrals || 0,
      };
    }),
  });
});

app.patch('/api/admin/users/:id/status', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const targetId = String(req.params.id);
  const newStatus = String(req.body?.status || '');
  const verificationStatus = req.body?.verificationStatus ? String(req.body.verificationStatus) : undefined;

  if (!['ACTIVE', 'SUSPENDED', 'BANNED'].includes(newStatus)) {
    res.status(400).json({error: 'Invalid status value.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const target = db.users.find((u) => u.id === targetId);
    if (!target) return {error: 'User not found.', status: 404 as const};
    if (
      (target.isPrimaryAdmin || normalizePhone(target.phone) === PRIMARY_ADMIN_PHONE || target.role === 'SUPER_ADMIN') &&
      newStatus !== 'ACTIVE'
    ) {
      return {error: 'The Primary SUPER ADMIN account is protected and cannot be suspended or banned.', status: 403 as const};
    }
    if (target.role === 'ADMIN' && actor.role !== 'SUPER_ADMIN') {
      return {error: 'Only Super Admin can change another administrator status.', status: 403 as const};
    }

    target.status = newStatus as 'ACTIVE' | 'SUSPENDED' | 'BANNED';
    if (verificationStatus && ['UNVERIFIED', 'PENDING', 'VERIFIED'].includes(verificationStatus)) {
      target.verificationStatus = verificationStatus as 'UNVERIFIED' | 'PENDING' | 'VERIFIED';
    }
    target.updatedAt = new Date().toISOString();
    if (newStatus !== 'ACTIVE') {
      db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    }

    pushAdminLog(
      db,
      actor,
      `USER_STATUS_${newStatus}`,
      'USER',
      target.id,
      `Updated ${target.name} (${target.userCode}) status to ${newStatus}.`
    );
    return {user: toSafeUser(target)};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.post('/api/admin/users/:id/balance', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const targetId = String(req.params.id);
  const direction = String(req.body?.direction || 'CREDIT');
  const amount = roundMoney(Number(req.body?.amount));
  const reason = sanitizeText(req.body?.reason, 240);

  if (!['CREDIT', 'DEBIT'].includes(direction) || !Number.isFinite(amount) || amount <= 0 || !reason) {
    res.status(400).json({error: 'Provide valid direction (CREDIT/DEBIT), positive amount, and reason.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const target = db.users.find((u) => u.id === targetId);
    if (!target) return {error: 'User not found.', status: 404 as const};
    try {
      const tx = applyLedgerTransaction(db, {
        userId: target.id,
        type: direction === 'CREDIT' ? 'ADMIN_CREDIT' : 'ADMIN_DEBIT',
        direction: direction as 'CREDIT' | 'DEBIT',
        amount,
        description: `Admin adjustment: ${reason}`,
        referenceId: actor.id,
        performedBy: actor.userCode,
      });
      pushAdminLog(
        db,
        actor,
        direction === 'CREDIT' ? 'BALANCE_CREDIT' : 'BALANCE_DEBIT',
        'WALLET',
        target.id,
        `${direction} ${db.app_settings.currencySymbol}${amount.toFixed(2)} for ${target.name} (${target.userCode}): ${reason}`
      );
      pushNotification(db, {
        userId: target.id,
        type: 'SYSTEM',
        title: direction === 'CREDIT' ? 'Wallet balance credited' : 'Wallet balance adjusted',
        message: `${direction === 'CREDIT' ? '+' : '-'}${db.app_settings.currencySymbol}${amount.toFixed(2)} — ${reason}`,
        linkTab: 'wallet',
      });
      return {transaction: tx, wallet: getOrCreateWallet(db, target.id)};
    } catch (err) {
      return {error: err instanceof Error ? err.message : 'Adjustment failed.', status: 400 as const};
    }
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.patch('/api/admin/users/:id/role', requireSuperAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const targetId = String(req.params.id);
  const newRole = String(req.body?.role || '') as UserRole;
  if (!['USER', 'ADMIN'].includes(newRole)) {
    res.status(400).json({error: 'Super Admin can assign USER or ADMIN roles only.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const target = db.users.find((u) => u.id === targetId);
    if (!target) return {error: 'User not found.', status: 404 as const};
    if (target.isPrimaryAdmin || normalizePhone(target.phone) === PRIMARY_ADMIN_PHONE) {
      return {error: 'Cannot demote the Primary SUPER ADMIN account.', status: 403 as const};
    }

    target.role = newRole;
    target.updatedAt = new Date().toISOString();

    if (newRole === 'ADMIN') {
      if (!db.admins.some((a) => a.userId === target.id)) {
        db.admins.push({
          id: createId('adm'),
          userId: target.id,
          phone: target.phone,
          email: target.email,
          role: 'ADMIN',
          badgeTitle: 'ADMIN',
          badgeSubtitle: 'POM POM GROUP',
          assignedBy: actor.id,
          createdAt: new Date().toISOString(),
        });
      }
    } else {
      db.admins = db.admins.filter((a) => a.userId !== target.id);
    }

    pushAdminLog(
      db,
      actor,
      `ROLE_SET_${newRole}`,
      'USER',
      target.id,
      `Assigned ${newRole} role to ${target.name} (${target.userCode}).`
    );
    return {user: toSafeUser(target)};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.get('/api/admin/admins', requireAdmin, (_req, res) => {
  const db = loadDb();
  const admins = db.admins.map((a) => {
    const u = db.users.find((usr) => usr.id === a.userId);
    return {
      ...a,
      name: u?.name || 'Unknown',
      userCode: u?.userCode || '',
      status: u?.status || 'ACTIVE',
      phoneVerified: u?.phoneVerified || false,
    };
  });
  res.json({admins, primaryAdminPhone: PRIMARY_ADMIN_PHONE});
});

app.get('/api/admin/transactions', requireAdmin, (req, res) => {
  const q = sanitizeText(req.query.q, 80).toLowerCase();
  const db = loadDb();
  let list = db.transactions;
  if (q) {
    list = list.filter(
      (t) =>
        t.txRef.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q) ||
        t.userId.toLowerCase().includes(q)
    );
  }
  const enriched = list.slice(0, 300).map((t) => {
    const u = db.users.find((usr) => usr.id === t.userId);
    return {
      ...t,
      userName: u?.name || 'Unknown',
      userCode: u?.userCode || t.userId,
    };
  });
  res.json({transactions: enriched});
});

// Admin Task Management
app.get('/api/admin/tasks', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({tasks: db.tasks});
});

app.post('/api/admin/tasks', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const title = sanitizeText(req.body?.title, 120);
  const description = sanitizeText(req.body?.description, 1200);
  const imageUrl = sanitizeUrl(req.body?.imageUrl);
  const linkUrl = sanitizeUrl(req.body?.linkUrl);
  const category = sanitizeText(req.body?.category || 'General', 40);
  const rewardAmount = roundMoney(Number(req.body?.rewardAmount));
  const deadline = sanitizeText(req.body?.deadline, 40);
  const maxCompletions = Math.max(0, Math.floor(Number(req.body?.maxCompletions || 0)));

  if (!title || !description || !Number.isFinite(rewardAmount) || rewardAmount <= 0) {
    res.status(400).json({error: 'Provide title, description, and a positive reward amount.'});
    return;
  }

  const task = await withDbTransaction((db) => {
    const now = new Date().toISOString();
    const doc = {
      id: createId('tsk'),
      title,
      description,
      imageUrl,
      linkUrl,
      category,
      rewardAmount,
      deadline,
      status: 'ACTIVE' as const,
      maxCompletions,
      completedCount: 0,
      createdBy: actor.id,
      createdAt: now,
      updatedAt: now,
    };
    db.tasks.unshift(doc);
    pushNotification(db, {
      userId: 'ALL',
      type: 'TASK',
      title: 'New task available',
      message: `${title} — Earn ${db.app_settings.currencySymbol}${rewardAmount.toFixed(2)} upon verified completion.`,
      linkTab: 'tasks',
    });
    pushAdminLog(db, actor, 'TASK_CREATED', 'TASK', doc.id, `Created task "${title}" (${db.app_settings.currencySymbol}${rewardAmount}).`);
    return doc;
  });

  res.status(201).json({task});
});

app.patch('/api/admin/tasks/:id', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const outcome = await withDbTransaction((db) => {
    const task = db.tasks.find((t) => t.id === id);
    if (!task) return {error: 'Task not found.', status: 404 as const};
    if (req.body?.title !== undefined) task.title = sanitizeText(req.body.title, 120);
    if (req.body?.description !== undefined) task.description = sanitizeText(req.body.description, 1200);
    if (req.body?.status && ['ACTIVE', 'PAUSED', 'EXPIRED'].includes(String(req.body.status))) {
      task.status = req.body.status;
    }
    if (req.body?.rewardAmount !== undefined) {
      const r = roundMoney(Number(req.body.rewardAmount));
      if (Number.isFinite(r) && r > 0) task.rewardAmount = r;
    }
    task.updatedAt = new Date().toISOString();
    pushAdminLog(db, actor, 'TASK_UPDATED', 'TASK', task.id, `Updated task "${task.title}" (${task.status}).`);
    return {task};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.delete('/api/admin/tasks/:id', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const outcome = await withDbTransaction((db) => {
    const idx = db.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return {error: 'Task not found.', status: 404 as const};
    const [removed] = db.tasks.splice(idx, 1);
    pushAdminLog(db, actor, 'TASK_DELETED', 'TASK', id, `Deleted task "${removed.title}".`);
    return {ok: true};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.get('/api/admin/task-submissions', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({submissions: db.task_submissions});
});

app.post('/api/admin/task-submissions/:id/review', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const decision = String(req.body?.decision || '');
  const reviewNote = sanitizeText(req.body?.reviewNote, 300);

  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({error: 'Decision must be APPROVED or REJECTED.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const sub = db.task_submissions.find((s) => s.id === id);
    if (!sub) return {error: 'Submission not found.', status: 404 as const};
    if (sub.status !== 'PENDING') {
      return {error: `Submission has already been ${sub.status.toLowerCase()}.`, status: 409 as const};
    }

    sub.status = decision as 'APPROVED' | 'REJECTED';
    sub.reviewNote = reviewNote;
    sub.reviewedBy = actor.id;
    sub.reviewedAt = new Date().toISOString();

    if (decision === 'APPROVED') {
      const task = db.tasks.find((t) => t.id === sub.taskId);
      const reward = roundMoney(sub.rewardAmount);
      // Guard against duplicate reward transaction for the same submission ID
      const alreadyPaid = db.transactions.some(
        (t) => t.type === 'TASK_REWARD' && t.referenceId === sub.id
      );
      if (!alreadyPaid) {
        applyLedgerTransaction(db, {
          userId: sub.userId,
          type: 'TASK_REWARD',
          direction: 'CREDIT',
          amount: reward,
          description: `Task reward: ${sub.taskTitle}`,
          referenceId: sub.id,
          performedBy: actor.userCode,
        });
        if (task) task.completedCount += 1;
      }
      pushNotification(db, {
        userId: sub.userId,
        type: 'TASK',
        title: 'Task submission approved',
        message: `"${sub.taskTitle}" approved! ${db.app_settings.currencySymbol}${reward.toFixed(2)} credited to your wallet.`,
        linkTab: 'wallet',
      });
    } else {
      pushNotification(db, {
        userId: sub.userId,
        type: 'TASK',
        title: 'Task submission rejected',
        message: `"${sub.taskTitle}" was rejected.${reviewNote ? ` Reason: ${reviewNote}` : ''}`,
        linkTab: 'tasks',
      });
    }

    pushAdminLog(
      db,
      actor,
      `TASK_SUBMISSION_${decision}`,
      'TASK_SUBMISSION',
      sub.id,
      `${decision} submission by ${sub.userName} (${sub.userCode}) for "${sub.taskTitle}".`
    );
    return {submission: sub};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

// Admin Video Management
app.get('/api/admin/videos', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({videos: db.videos});
});

app.post('/api/admin/videos', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const title = sanitizeText(req.body?.title, 140);
  const description = sanitizeText(req.body?.description, 1200);
  const thumbnailUrl = sanitizeUrl(req.body?.thumbnailUrl);
  const videoUrl = sanitizeUrl(req.body?.videoUrl);
  const category = sanitizeText(req.body?.category || 'General', 40);
  const duration = sanitizeText(req.body?.duration || '', 20);
  const status = req.body?.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';

  if (!title || !videoUrl) {
    res.status(400).json({error: 'Provide video title and a valid video URL (https:// or YouTube).'});
    return;
  }

  const video = await withDbTransaction((db) => {
    const now = new Date().toISOString();
    const doc = {
      id: createId('vid'),
      title,
      description,
      thumbnailUrl,
      videoUrl,
      sourceType: 'URL' as const,
      category,
      categoryId: null,
      tags: [] as string[],
      duration,
      isHD: true,
      isPremium: false,
      isFeatured: false,
      accessType: 'FREE' as const,
      optionalPreRollAdEnabled: false,
      consentConfirmed: true,
      status: status as 'PUBLISHED' | 'DRAFT',
      views: 0,
      downloadsCount: 0,
      likesCount: 0,
      commentsCount: 0,
      multiPartEnabled: false,
      publishedAt: now,
      createdBy: actor.id,
      createdAt: now,
      updatedAt: now,
    };
    db.videos.unshift(doc);
    if (status === 'PUBLISHED') {
      pushNotification(db, {
        userId: 'ALL',
        type: 'VIDEO',
        title: 'New video published',
        message: `${title} is now available in the Video Library.`,
        linkTab: 'videos',
      });
    }
    pushAdminLog(db, actor, 'VIDEO_CREATED', 'VIDEO', doc.id, `Uploaded video "${title}" (${status}).`);
    return doc;
  });

  res.status(201).json({video});
});

app.patch('/api/admin/videos/:id', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const outcome = await withDbTransaction((db) => {
    const video = db.videos.find((v) => v.id === id);
    if (!video) return {error: 'Video not found.', status: 404 as const};
    if (req.body?.title !== undefined) video.title = sanitizeText(req.body.title, 140);
    if (req.body?.description !== undefined) video.description = sanitizeText(req.body.description, 1200);
    if (req.body?.category !== undefined) video.category = sanitizeText(req.body.category, 40);
    if (req.body?.thumbnailUrl !== undefined) video.thumbnailUrl = sanitizeUrl(req.body.thumbnailUrl);
    if (req.body?.videoUrl !== undefined) {
      const clean = sanitizeUrl(req.body.videoUrl);
      if (clean) video.videoUrl = clean;
    }
    if (req.body?.status && ['PUBLISHED', 'DRAFT'].includes(String(req.body.status))) {
      video.status = req.body.status;
    }
    video.updatedAt = new Date().toISOString();
    pushAdminLog(db, actor, 'VIDEO_UPDATED', 'VIDEO', video.id, `Updated video "${video.title}".`);
    return {video};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.delete('/api/admin/videos/:id', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const outcome = await withDbTransaction((db) => {
    const idx = db.videos.findIndex((v) => v.id === id);
    if (idx === -1) return {error: 'Video not found.', status: 404 as const};
    const [removed] = db.videos.splice(idx, 1);
    pushAdminLog(db, actor, 'VIDEO_DELETED', 'VIDEO', id, `Deleted video "${removed.title}".`);
    return {ok: true};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

// Admin Posts & Announcements
app.get('/api/admin/posts', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({posts: db.posts});
});

app.post('/api/admin/posts', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const title = sanitizeText(req.body?.title, 160);
  const content = sanitizeText(req.body?.content, 4000);
  const imageUrl = sanitizeUrl(req.body?.imageUrl);
  const type = req.body?.type === 'ANNOUNCEMENT' ? 'ANNOUNCEMENT' : 'POST';

  if (!title || !content) {
    res.status(400).json({error: 'Provide both post title and content.'});
    return;
  }

  const post = await withDbTransaction((db) => {
    const now = new Date().toISOString();
    const doc = {
      id: createId('pst'),
      title,
      content,
      imageUrl,
      type: type as 'POST' | 'ANNOUNCEMENT',
      status: 'PUBLISHED' as const,
      likes: [],
      commentsCount: 0,
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.role,
      createdAt: now,
      updatedAt: now,
    };
    db.posts.unshift(doc);
    pushNotification(db, {
      userId: 'ALL',
      type: type === 'ANNOUNCEMENT' ? 'ANNOUNCEMENT' : 'POST',
      title: type === 'ANNOUNCEMENT' ? 'Official announcement' : 'New community post',
      message: title,
      linkTab: 'posts',
    });
    pushAdminLog(db, actor, 'POST_CREATED', 'POST', doc.id, `Published ${type.toLowerCase()} "${title}".`);
    return doc;
  });

  res.status(201).json({post});
});

app.patch('/api/admin/posts/:id', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const outcome = await withDbTransaction((db) => {
    const post = db.posts.find((p) => p.id === id);
    if (!post) return {error: 'Post not found.', status: 404 as const};
    if (req.body?.title !== undefined) post.title = sanitizeText(req.body.title, 160);
    if (req.body?.content !== undefined) post.content = sanitizeText(req.body.content, 4000);
    if (req.body?.imageUrl !== undefined) post.imageUrl = sanitizeUrl(req.body.imageUrl);
    if (req.body?.status && ['PUBLISHED', 'ARCHIVED'].includes(String(req.body.status))) {
      post.status = req.body.status;
    }
    post.updatedAt = new Date().toISOString();
    pushAdminLog(db, actor, 'POST_UPDATED', 'POST', post.id, `Edited post "${post.title}".`);
    return {post};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.delete('/api/admin/posts/:id', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const outcome = await withDbTransaction((db) => {
    const idx = db.posts.findIndex((p) => p.id === id);
    if (idx === -1) return {error: 'Post not found.', status: 404 as const};
    const [removed] = db.posts.splice(idx, 1);
    db.comments = db.comments.filter((c) => c.postId !== id);
    pushAdminLog(db, actor, 'POST_DELETED', 'POST', id, `Deleted post "${removed.title}".`);
    return {ok: true};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.delete('/api/admin/comments/:id', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  await withDbTransaction((db) => {
    const comment = db.comments.find((c) => c.id === id);
    if (!comment) return;
    db.comments = db.comments.filter((c) => c.id !== id);
    const post = db.posts.find((p) => p.id === comment.postId);
    if (post) {
      post.commentsCount = db.comments.filter((c) => c.postId === post.id).length;
    }
    pushAdminLog(db, actor, 'COMMENT_DELETED', 'COMMENT', id, `Removed comment by ${comment.authorName}.`);
  });
  res.json({ok: true});
});

// Admin Deposits & Withdrawals
app.get('/api/admin/deposits', requireAdmin, (_req, res) => {
  res.json({deposits: loadDb().deposits});
});

app.post('/api/admin/deposits/:id/review', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const decision = String(req.body?.decision || '');
  const adminNote = sanitizeText(req.body?.adminNote, 300);

  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({error: 'Decision must be APPROVED or REJECTED.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const dep = db.deposits.find((d) => d.id === id);
    if (!dep) return {error: 'Deposit request not found.', status: 404 as const};
    if (dep.status !== 'PENDING') {
      return {error: `Deposit has already been ${dep.status.toLowerCase()}.`, status: 409 as const};
    }

    dep.status = decision as 'APPROVED' | 'REJECTED';
    dep.adminNote = adminNote;
    dep.reviewedBy = actor.id;
    dep.reviewedAt = new Date().toISOString();

    if (decision === 'APPROVED') {
      applyLedgerTransaction(db, {
        userId: dep.userId,
        type: 'DEPOSIT',
        direction: 'CREDIT',
        amount: dep.amount,
        description: `Approved ${dep.method} deposit (TX: ${dep.txId})`,
        referenceId: dep.id,
        performedBy: actor.userCode,
      });
      pushNotification(db, {
        userId: dep.userId,
        type: 'DEPOSIT',
        title: 'Deposit approved',
        message: `${db.app_settings.currencySymbol}${dep.amount.toFixed(2)} via ${dep.method} has been credited to your wallet.`,
        linkTab: 'wallet',
      });
    } else {
      pushNotification(db, {
        userId: dep.userId,
        type: 'DEPOSIT',
        title: 'Deposit rejected',
        message: `Deposit request ${dep.txId} (${db.app_settings.currencySymbol}${dep.amount.toFixed(2)}) was rejected.${adminNote ? ` Reason: ${adminNote}` : ''}`,
        linkTab: 'wallet',
      });
    }

    pushAdminLog(
      db,
      actor,
      `DEPOSIT_${decision}`,
      'DEPOSIT',
      dep.id,
      `${decision} ${db.app_settings.currencySymbol}${dep.amount.toFixed(2)} deposit for ${dep.userName} (${dep.txId}).`
    );
    return {deposit: dep};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.get('/api/admin/withdrawals', requireAdmin, (_req, res) => {
  res.json({withdrawals: loadDb().withdrawals});
});

app.post('/api/admin/withdrawals/:id/review', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const decision = String(req.body?.decision || '');
  const adminNote = sanitizeText(req.body?.adminNote, 300);

  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({error: 'Decision must be APPROVED or REJECTED.'});
    return;
  }

  const outcome = await withDbTransaction((db) => {
    const wdr = db.withdrawals.find((w) => w.id === id);
    if (!wdr) return {error: 'Withdrawal request not found.', status: 404 as const};
    if (wdr.status !== 'PENDING') {
      return {error: `Withdrawal has already been ${wdr.status.toLowerCase()}.`, status: 409 as const};
    }

    if (decision === 'APPROVED') {
      try {
        applyLedgerTransaction(db, {
          userId: wdr.userId,
          type: 'WITHDRAWAL',
          direction: 'DEBIT',
          amount: wdr.amount,
          description: `Approved ${wdr.method} withdrawal to ${wdr.accountNumber}`,
          referenceId: wdr.id,
          performedBy: actor.userCode,
        });
      } catch (err) {
        return {error: err instanceof Error ? err.message : 'Insufficient balance.', status: 400 as const};
      }
      pushNotification(db, {
        userId: wdr.userId,
        type: 'WITHDRAWAL',
        title: 'Withdrawal approved',
        message: `${db.app_settings.currencySymbol}${wdr.amount.toFixed(2)} sent to ${wdr.method} (${wdr.accountNumber}).`,
        linkTab: 'wallet',
      });
    } else {
      pushNotification(db, {
        userId: wdr.userId,
        type: 'WITHDRAWAL',
        title: 'Withdrawal rejected',
        message: `Withdrawal of ${db.app_settings.currencySymbol}${wdr.amount.toFixed(2)} was rejected.${adminNote ? ` Reason: ${adminNote}` : ''}`,
        linkTab: 'wallet',
      });
    }

    wdr.status = decision as 'APPROVED' | 'REJECTED';
    wdr.adminNote = adminNote;
    wdr.reviewedBy = actor.id;
    wdr.reviewedAt = new Date().toISOString();

    pushAdminLog(
      db,
      actor,
      `WITHDRAWAL_${decision}`,
      'WITHDRAWAL',
      wdr.id,
      `${decision} ${db.app_settings.currencySymbol}${wdr.amount.toFixed(2)} withdrawal for ${wdr.userName}.`
    );
    return {withdrawal: wdr};
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

// Admin Referrals, Reports, Broadcast, Settings, Logs
app.get('/api/admin/referrals', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({referrals: db.referrals, bonusAmount: db.app_settings.referralBonusAmount});
});

app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  res.json({reports: loadDb().reports});
});

app.post('/api/admin/reports/:id/review', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const id = String(req.params.id);
  const status = String(req.body?.status || '');
  if (!['RESOLVED', 'DISMISSED'].includes(status)) {
    res.status(400).json({error: 'Status must be RESOLVED or DISMISSED.'});
    return;
  }
  const outcome = await withDbTransaction((db) => {
    const report = db.reports.find((r) => r.id === id);
    if (!report) return {error: 'Report not found.', status: 404 as const};
    report.status = status as 'RESOLVED' | 'DISMISSED';
    report.reviewedBy = actor.id;
    report.reviewedAt = new Date().toISOString();
    pushAdminLog(db, actor, `REPORT_${status}`, 'REPORT', report.id, `Marked report ${status.toLowerCase()}.`);
    return {report};
  });
  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({error: outcome.error});
    return;
  }
  res.json(outcome);
});

app.post('/api/admin/notifications/broadcast', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const title = sanitizeText(req.body?.title, 140);
  const message = sanitizeText(req.body?.message, 500);
  const targetUserId = sanitizeText(req.body?.targetUserId || 'ALL', 80);

  if (!title || !message) {
    res.status(400).json({error: 'Provide notification title and message.'});
    return;
  }

  const notif = await withDbTransaction((db) => {
    const doc = pushNotification(db, {
      userId: targetUserId || 'ALL',
      type: 'ANNOUNCEMENT',
      title,
      message,
      linkTab: 'notifications',
    });
    pushAdminLog(db, actor, 'NOTIFICATION_BROADCAST', 'NOTIFICATION', doc.id, `Sent "${title}" to ${targetUserId || 'ALL'}.`);
    return doc;
  });

  res.status(201).json({notification: notif});
});

app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  res.json({settings: loadDb().app_settings});
});

app.patch('/api/admin/settings', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const settings = await withDbTransaction((db) => {
    const s = db.app_settings;
    if (req.body?.referralBonusAmount !== undefined) {
      const val = roundMoney(Number(req.body.referralBonusAmount));
      if (Number.isFinite(val) && val >= 0) s.referralBonusAmount = val;
    }
    if (req.body?.minDeposit !== undefined) {
      const val = roundMoney(Number(req.body.minDeposit));
      if (Number.isFinite(val) && val >= 0) s.minDeposit = val;
    }
    if (req.body?.minWithdrawal !== undefined) {
      const val = roundMoney(Number(req.body.minWithdrawal));
      if (Number.isFinite(val) && val >= 0) s.minWithdrawal = val;
    }
    if (req.body?.currencySymbol !== undefined) {
      s.currencySymbol = sanitizeText(req.body.currencySymbol, 6) || '৳';
    }
    if (req.body?.supportContact !== undefined) {
      s.supportContact = sanitizeText(req.body.supportContact, 100);
    }
    if (req.body?.announcementsBanner !== undefined) {
      s.announcementsBanner = sanitizeText(req.body.announcementsBanner, 280);
    }
    if (typeof req.body?.ageGateEnabled === 'boolean') s.ageGateEnabled = req.body.ageGateEnabled;
    if (typeof req.body?.registrationOpen === 'boolean') s.registrationOpen = req.body.registrationOpen;
    if (typeof req.body?.maintenanceMode === 'boolean') s.maintenanceMode = req.body.maintenanceMode;
    if (Array.isArray(req.body?.depositMethods)) {
      const cleaned: DepositMethodConfig[] = req.body.depositMethods
        .slice(0, 6)
        .map((m: Record<string, unknown>) => ({
          name: sanitizeText(m?.name, 30),
          accountNumber: sanitizeText(m?.accountNumber, 40),
          type: ['Personal', 'Merchant', 'Agent'].includes(String(m?.type))
            ? (String(m.type) as 'Personal' | 'Merchant' | 'Agent')
            : 'Personal',
          instructions: sanitizeText(m?.instructions, 240),
        }))
        .filter((m: DepositMethodConfig) => m.name && m.accountNumber);
      if (cleaned.length > 0) s.depositMethods = cleaned;
    }
    s.updatedAt = new Date().toISOString();
    pushAdminLog(db, actor, 'SETTINGS_UPDATED', 'APP_SETTINGS', 'global', 'Updated platform settings and reward rates.');
    return s;
  });

  res.json({settings});
});

app.get('/api/admin/logs', requireAdmin, (_req, res) => {
  res.json({logs: loadDb().admin_logs.slice(0, 300)});
});

// Streaming, Guest Account, Social, Adsterra & 15-section Admin routes
app.use('/api', createStreamRouter());
app.use('/api', createMultipartRouter());

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({error: 'API endpoint not found.'});
});

// ---------- STATIC / VITE INTEGRATION ----------

async function startServer(): Promise<void> {
  loadDb();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`POM POM GROUP server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
