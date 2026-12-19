import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type {Request, Response, NextFunction} from 'express';
import {
  VIDEO_UPLOADS_DIR,
  createId,
  generateReferralCode,
  generateSlug,
  generateUserCode,
  getOrCreateWallet,
  loadDb,
  pushAdminLog,
  pushNotification,
  withDbTransaction,
} from './db.ts';
import {
  PRIMARY_ADMIN_PHONE,
  generateToken,
  hashIp,
  hashPassword,
  isSecureRequest,
  isValidEmail,
  isValidPhone,
  normalizePhone,
  parseCookies,
  sanitizeText,
  sanitizeUrl,
  sha256,
  toSafeUser,
} from './security.ts';
import type {
  AdPlacement,
  AdType,
  AdvertisementDoc,
  CommentDoc,
  DatabaseSchema,
  MembershipTier,
  UserDoc,
  VideoAccessType,
  VideoDoc,
} from './types.ts';

const SESSION_COOKIE_NAME = 'pompom_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const VIEW_DEDUP_MS = 6 * 60 * 60 * 1000; // 6-hour deduplication window per user/session
const MIN_WATCH_SECONDS = 5; // Genuine view threshold

interface AuthedReq extends Request {
  authUser?: UserDoc;
  authTokenHash?: string;
}

function getBadgeForUser(user: UserDoc): {title: string; subtitle: string} | null {
  if (user.role === 'SUPER_ADMIN') return {title: '👑 SUPER ADMIN', subtitle: 'POM POM GROUP'};
  if (user.role === 'ADMIN') return {title: 'ADMIN', subtitle: 'POM POM GROUP'};
  return null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (secure) parts.push('Secure', 'SameSite=None', 'Partitioned');
  else parts.push('SameSite=Lax');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function resolveSessionUser(req: Request): {user: UserDoc; tokenHash: string} | null {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim() || null;
  }
  if (!token) {
    const cookies = parseCookies(req.headers.cookie);
    token = cookies[SESSION_COOKIE_NAME] || null;
  }
  if (!token) return null;
  const tokenHash = sha256(token);
  const db = loadDb();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) return null;
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'ACTIVE') return null;
  return {user, tokenHash};
}

function optionalAuth(req: AuthedReq, _res: Response, next: NextFunction): void {
  const found = resolveSessionUser(req);
  if (found) {
    req.authUser = found.user;
    req.authTokenHash = found.tokenHash;
  }
  next();
}

function requireUser(req: AuthedReq, res: Response, next: NextFunction): void {
  const found = resolveSessionUser(req);
  if (!found) {
    res.status(401).json({error: 'Session required. Refresh to initialize a guest session or sign in.'});
    return;
  }
  req.authUser = found.user;
  req.authTokenHash = found.tokenHash;
  next();
}

function requireAdmin(req: AuthedReq, res: Response, next: NextFunction): void {
  requireUser(req, res, () => {
    const u = req.authUser!;
    if (u.role !== 'ADMIN' && u.role !== 'SUPER_ADMIN') {
      res.status(403).json({error: 'Administrator access required.'});
      return;
    }
    next();
  });
}

function computeTrendingScore(video: VideoDoc): number {
  const ageHours = Math.max(
    1,
    (Date.now() - new Date(video.publishedAt || video.createdAt).getTime()) / 3600000
  );
  const engagement = video.views + video.likesCount * 6 + video.commentsCount * 4;
  return engagement / Math.pow(ageHours + 2, 0.75);
}

function hasActivePremium(user: UserDoc | undefined): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') return true;
  if (user.membershipTier !== 'PREMIUM') return false;
  if (!user.membershipExpiresAt) return true;
  return new Date(user.membershipExpiresAt).getTime() > Date.now();
}

function canWatchVideo(video: VideoDoc, user: UserDoc | undefined): {
  allowed: boolean;
  reason: string | null;
} {
  if (user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN')) {
    return {allowed: true, reason: null};
  }
  const access = video.accessType || (video.isPremium ? 'PREMIUM' : 'FREE');
  if (access === 'FREE') return {allowed: true, reason: null};
  if (access === 'MEMBERSHIP') {
    if (!user || user.isGuest) {
      return {
        allowed: false,
        reason: 'Register or sign in to a free member account to watch this video.',
      };
    }
    return {allowed: true, reason: null};
  }
  if (access === 'PREMIUM') {
    if (!hasActivePremium(user)) {
      return {
        allowed: false,
        reason: 'This video requires active Premium membership access.',
      };
    }
    return {allowed: true, reason: null};
  }
  return {allowed: true, reason: null};
}

function toPublicVideo(
  video: VideoDoc,
  db: DatabaseSchema,
  user: UserDoc | undefined
) {
  const realLikes = db.likes.filter((l) => l.videoId === video.id).length;
  const realComments = db.comments.filter((c) => c.videoId === video.id).length;
  const likesCount = Math.max(video.likesCount || 0, realLikes);
  const commentsCount = Math.max(video.commentsCount || 0, realComments);
  const access = canWatchVideo(video, user);
  const parts = db.video_parts.filter((p) => p.videoId === video.id && p.enabled && p.published);
  const downloadsCount = Math.max(
    video.downloadsCount || 0,
    parts.reduce((sum, p) => sum + (p.downloadsCount || 0), 0)
  );
  return {
    id: video.id,
    title: video.title,
    description: video.description,
    thumbnailUrl: video.thumbnailUrl,
    category: video.category,
    categoryId: video.categoryId,
    tags: video.tags || [],
    duration: video.duration,
    isHD: Boolean(video.isHD),
    isPremium: Boolean(video.isPremium),
    isFeatured: Boolean(video.isFeatured),
    accessType: video.accessType || (video.isPremium ? 'PREMIUM' : 'FREE'),
    optionalPreRollAdEnabled: Boolean(video.optionalPreRollAdEnabled),
    status: video.status,
    views: video.views || 0,
    downloadsCount,
    partsCount: parts.length,
    multiPartEnabled: parts.length > 0,
    likesCount,
    commentsCount,
    publishedAt: video.publishedAt,
    createdAt: video.createdAt,
    unlocked: access.allowed,
    lockReason: access.reason,
    likedByMe: user ? db.likes.some((l) => l.videoId === video.id && l.userId === user.id) : false,
    favoritedByMe: user
      ? db.favorites.some((f) => f.videoId === video.id && f.userId === user.id)
      : false,
  };
}

function detectVideoMagic(buf: Buffer): 'mp4' | 'webm' | 'ogg' | null {
  if (buf.length < 16) return null;
  // MP4 / MOV: 'ftyp' at bytes 4..8
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return 'mp4';
  // WebM / MKV EBML header: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm';
  // Ogg: 'OggS'
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') return 'ogg';
  return null;
}

export function createStreamRouter(): express.Router {
  const router = express.Router();

  // ---------- AUTOMATIC GUEST ACCOUNT ----------
  router.post('/auth/guest', async (req, res) => {
    try {
      const existing = resolveSessionUser(req);
      if (existing) {
        const db = loadDb();
        res.json({
          user: toSafeUser(existing.user),
          badge: getBadgeForUser(existing.user),
          wallet: getOrCreateWallet(db, existing.user.id),
          isNew: false,
        });
        return;
      }

      const ipHash = hashIp(req.ip || req.socket.remoteAddress || 'unknown');
      const userAgent = sanitizeText(req.headers['user-agent'] || 'Unknown device', 160);

      const outcome = await withDbTransaction((db) => {
        if (db.app_settings.guestBrowsingEnabled === false) {
          return {error: 'Guest sessions are currently disabled.', status: 403 as const};
        }
        const now = new Date().toISOString();
        const guestSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
        const userId = createId('gst');
        const userCode = generateUserCode(db);
        const {hash, salt} = hashPassword(crypto.randomBytes(24).toString('hex'));

        const guestUser: UserDoc = {
          id: userId,
          userCode,
          name: `Guest ${guestSuffix}`,
          username: `guest_${guestSuffix.toLowerCase()}`,
          email: `guest_${guestSuffix.toLowerCase()}@guest.local`,
          phone: '',
          passwordHash: hash,
          passwordSalt: salt,
          phoneVerified: false,
          emailVerified: false,
          verificationStatus: 'UNVERIFIED',
          role: 'USER',
          status: 'ACTIVE',
          isGuest: true,
          membershipTier: 'FREE',
          membershipExpiresAt: null,
          avatarUrl: '',
          contactInfo: '',
          bio: '',
          referralCode: generateReferralCode(db),
          referredBy: null,
          ageVerified18Plus: true,
          isPrimaryAdmin: false,
          loginHistory: [{at: now, ipHash, userAgent}],
          watchHistory: [],
          createdAt: now,
          updatedAt: now,
          lastLoginAt: now,
        };

        db.users.unshift(guestUser);
        const wallet = getOrCreateWallet(db, userId);
        const token = generateToken(32);
        db.sessions.push({
          tokenHash: sha256(token),
          userId,
          createdAt: now,
          expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
          userAgent,
        });
        return {user: guestUser, wallet, token};
      });

      if ('error' in outcome) {
        res.status(outcome.status ?? 403).json({error: outcome.error});
        return;
      }

      setSessionCookie(req, res, outcome.token);
      res.status(201).json({
        token: outcome.token,
        user: toSafeUser(outcome.user),
        badge: getBadgeForUser(outcome.user),
        wallet: outcome.wallet,
        isNew: true,
      });
    } catch (err) {
      console.error('Guest auth error:', err);
      res.status(500).json({error: 'Unable to initialize guest session.'});
    }
  });

  // Upgrade guest account to a full registered account preserving likes, favorites & history
  router.post('/auth/upgrade-guest', requireUser, async (req: AuthedReq, res) => {
    const user = req.authUser!;
    if (!user.isGuest) {
      res.status(400).json({error: 'This account is already registered.'});
      return;
    }
    const name = sanitizeText(req.body?.name, 80);
    const usernameRaw = sanitizeText(req.body?.username, 32)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const phone = req.body?.phone ? normalizePhone(String(req.body.phone)) : '';
    const password = String(req.body?.password || '');

    if (name.length < 2 || usernameRaw.length < 3 || password.length < 8) {
      res.status(400).json({error: 'Provide name, username (3+ chars), and password (8+ chars).'});
      return;
    }
    if (!email && !phone) {
      res.status(400).json({error: 'Provide an email address or phone number.'});
      return;
    }
    if (email && !isValidEmail(email)) {
      res.status(400).json({error: 'Invalid email address.'});
      return;
    }
    if (phone && !isValidPhone(phone)) {
      res.status(400).json({error: 'Invalid phone number.'});
      return;
    }

    const outcome = await withDbTransaction((db) => {
      const target = db.users.find((u) => u.id === user.id);
      if (!target) return {error: 'Account not found.', status: 404 as const};
      if (db.users.some((u) => u.id !== target.id && u.username === usernameRaw)) {
        return {error: 'Username is already taken.', status: 409 as const};
      }
      if (email && db.users.some((u) => u.id !== target.id && u.email === email)) {
        return {error: 'Email is already registered.', status: 409 as const};
      }
      if (phone && db.users.some((u) => u.id !== target.id && normalizePhone(u.phone) === phone)) {
        return {
          error:
            phone === PRIMARY_ADMIN_PHONE
              ? 'This protected owner phone number is reserved.'
              : 'Phone number is already registered.',
          status: 409 as const,
        };
      }

      const {hash, salt} = hashPassword(password);
      target.name = name;
      target.username = usernameRaw;
      target.email = email || `${usernameRaw}@member.local`;
      target.phone = phone;
      target.contactInfo = phone || email;
      target.passwordHash = hash;
      target.passwordSalt = salt;
      target.isGuest = false;
      target.membershipTier = target.membershipTier === 'PREMIUM' ? 'PREMIUM' : 'MEMBER';
      target.updatedAt = new Date().toISOString();
      return {user: target};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.json({user: toSafeUser(outcome.user), badge: getBadgeForUser(outcome.user)});
  });

  // ---------- VIDEO FILE UPLOAD & RANGE STREAMING ----------
  router.post(
    '/upload/video',
    requireAdmin,
    express.json({limit: '36mb'}),
    (req: AuthedReq, res) => {
      try {
        const dataUrl = String(req.body?.dataUrl || '');
        const match = /^data:video\/(mp4|webm|ogg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
        if (!match) {
          res.status(400).json({error: 'Only MP4, WebM, or OGG video uploads are supported.'});
          return;
        }
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length > 25 * 1024 * 1024) {
          res.status(400).json({error: 'Direct video upload limit is 25 MB. Use an authorized HTTPS URL for larger files.'});
          return;
        }
        const ext = detectVideoMagic(buffer);
        if (!ext) {
          res.status(400).json({error: 'Uploaded file is not a valid video container.'});
          return;
        }
        const filename = `${createId('vidf')}.${ext}`;
        const targetPath = path.resolve(VIDEO_UPLOADS_DIR, filename);
        if (!targetPath.startsWith(VIDEO_UPLOADS_DIR + path.sep)) {
          res.status(400).json({error: 'Invalid upload path.'});
          return;
        }
        fs.writeFileSync(targetPath, buffer);
        res.status(201).json({url: `/api/uploads/videos/${filename}`});
      } catch {
        res.status(500).json({error: 'Failed to store uploaded video.'});
      }
    }
  );

  router.get('/uploads/videos/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^vidf_[a-f0-9]{16}\.(mp4|webm|ogg)$/.test(filename)) {
      res.status(404).json({error: 'Not found.'});
      return;
    }
    const resolved = path.resolve(VIDEO_UPLOADS_DIR, filename);
    if (!resolved.startsWith(VIDEO_UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({error: 'Not found.'});
      return;
    }
    const stat = fs.statSync(resolved);
    const ext = path.extname(resolved).slice(1);
    const contentType = `video/${ext}`;
    const range = req.headers.range;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Number.parseInt(parts[0], 10);
      const end = parts[1] ? Number.parseInt(parts[1], 10) : stat.size - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start >= stat.size || end >= stat.size || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', end - start + 1);
      res.setHeader('Content-Type', contentType);
      fs.createReadStream(resolved, {start, end}).pipe(res);
    } else {
      res.setHeader('Content-Length', stat.size);
      res.setHeader('Content-Type', contentType);
      fs.createReadStream(resolved).pipe(res);
    }
  });

  // ---------- PUBLIC STREAMING DISCOVERY ----------
  router.get('/stream/home', optionalAuth, (req: AuthedReq, res) => {
    const db = loadDb();
    const user = req.authUser;
    const published = db.videos.filter((v) => v.status === 'PUBLISHED');

    const featured = published.filter((v) => v.isFeatured).slice(0, 8);
    const featuredFinal = (featured.length > 0 ? featured : published.slice(0, 5)).map((v) =>
      toPublicVideo(v, db, user)
    );

    const trending = [...published]
      .sort((a, b) => computeTrendingScore(b) - computeTrendingScore(a))
      .slice(0, 12)
      .map((v) => toPublicVideo(v, db, user));

    const latest = [...published]
      .sort((a, b) => new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime())
      .slice(0, 12)
      .map((v) => toPublicVideo(v, db, user));

    const mostViewed = [...published]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 12)
      .map((v) => toPublicVideo(v, db, user));

    const premium = published
      .filter((v) => v.isPremium || v.accessType === 'PREMIUM')
      .slice(0, 12)
      .map((v) => toPublicVideo(v, db, user));

    const categories = [...db.categories]
      .sort((a, b) => a.order - b.order)
      .map((c) => ({
        ...c,
        videoCount: published.filter(
          (v) => v.categoryId === c.id || v.category.toLowerCase() === c.name.toLowerCase()
        ).length,
      }));

    const banners = db.homepage_banners
      .filter((b) => b.enabled)
      .sort((a, b) => a.order - b.order);

    const ads = db.advertisements
      .filter((a) => a.enabled)
      .sort((a, b) => a.order - b.order);

    res.json({
      featured: featuredFinal,
      trending,
      latest,
      mostViewed,
      premium,
      categories,
      banners,
      ads,
      siteInfo: {
        appName: db.app_settings.appName,
        tagline: db.app_settings.tagline,
        announcementsBanner: db.app_settings.announcementsBanner,
        aboutText: db.app_settings.aboutText,
        privacyPolicyText: db.app_settings.privacyPolicyText,
        termsOfServiceText: db.app_settings.termsOfServiceText,
        supportContact: db.app_settings.supportContact,
        supportEmail: db.app_settings.supportEmail,
        dmcaContactEmail: db.app_settings.dmcaContactEmail,
        optionalPreRollAds: db.app_settings.optionalPreRollAds,
        ageGateEnabled: db.app_settings.ageGateEnabled,
      },
    });
  });

  router.get('/stream/videos', optionalAuth, (req: AuthedReq, res) => {
    const db = loadDb();
    const user = req.authUser;
    const section = sanitizeText(req.query.section || 'all', 30);
    const category = sanitizeText(req.query.category || '', 60).toLowerCase();
    const q = sanitizeText(req.query.q || '', 120).toLowerCase();
    const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));

    let list = db.videos.filter((v) => v.status === 'PUBLISHED');

    if (category && category !== 'all') {
      list = list.filter(
        (v) =>
          v.category.toLowerCase() === category ||
          v.categoryId === category ||
          (v.tags || []).some((t) => t.toLowerCase() === category)
      );
    }
    if (q) {
      list = list.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q) ||
          (v.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    if (section === 'trending') {
      list = [...list].sort((a, b) => computeTrendingScore(b) - computeTrendingScore(a));
    } else if (section === 'most-viewed') {
      list = [...list].sort((a, b) => (b.views || 0) - (a.views || 0));
    } else if (section === 'premium') {
      list = list.filter((v) => v.isPremium || v.accessType === 'PREMIUM');
    } else {
      list = [...list].sort(
        (a, b) => new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime()
      );
    }

    res.json({
      videos: list.slice(0, limit).map((v) => toPublicVideo(v, db, user)),
      total: list.length,
    });
  });

  router.get('/stream/categories', (_req, res) => {
    const db = loadDb();
    const published = db.videos.filter((v) => v.status === 'PUBLISHED');
    const categories = [...db.categories]
      .sort((a, b) => a.order - b.order)
      .map((c) => ({
        ...c,
        videoCount: published.filter(
          (v) => v.categoryId === c.id || v.category.toLowerCase() === c.name.toLowerCase()
        ).length,
      }));
    res.json({categories});
  });

  router.get('/stream/videos/:id', optionalAuth, (req: AuthedReq, res) => {
    const db = loadDb();
    const user = req.authUser;
    const id = String(req.params.id);
    const video = db.videos.find(
      (v) => v.id === id && (v.status === 'PUBLISHED' || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN')
    );
    if (!video) {
      res.status(404).json({error: 'Video not found.'});
      return;
    }

    const pub = toPublicVideo(video, db, user);
    const others = db.videos.filter((v) => v.status === 'PUBLISHED' && v.id !== video.id);
    const related = [...others]
      .sort((a, b) => {
        const aMatch = a.category === video.category ? 1 : 0;
        const bMatch = b.category === video.category ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return computeTrendingScore(b) - computeTrendingScore(a);
      })
      .slice(0, 10)
      .map((v) => toPublicVideo(v, db, user));

    const comments = db.comments
      .filter((c) => c.videoId === video.id)
      .map((c) => ({
        ...c,
        likesCount: Array.isArray(c.likes) ? c.likes.length : 0,
        likedByMe: user && Array.isArray(c.likes) ? c.likes.includes(user.id) : false,
      }));
    const ads = db.advertisements
      .filter((a) => a.enabled && (a.placement === 'VIDEO_DETAIL' || a.placement === 'SIDEBAR'))
      .sort((a, b) => a.order - b.order);

    res.json({
      video: {
        ...pub,
        // Never leak the playback source URL when the video is locked for this viewer
        videoUrl: pub.unlocked ? video.videoUrl : '',
        sourceType: video.sourceType || 'URL',
      },
      nextVideo: related[0] || null,
      related,
      comments,
      ads,
    });
  });

  // ---------- GENUINE VIEW COUNT (Threshold + Deduplication) ----------
  router.post('/stream/videos/:id/view', optionalAuth, async (req: AuthedReq, res) => {
    const id = String(req.params.id);
    const watchSeconds = Math.max(0, Number(req.body?.watchSeconds || 0));
    if (watchSeconds < MIN_WATCH_SECONDS) {
      res.json({counted: false, reason: `Minimum ${MIN_WATCH_SECONDS}s playback required.`});
      return;
    }

    const user = req.authUser;
    const sessionHash = req.authTokenHash
      ? req.authTokenHash.slice(0, 20)
      : hashIp(`${req.ip || 'unknown'}:${req.headers['user-agent'] || ''}`);
    const viewerId = user?.id || `anon_${sessionHash}`;
    const nowMs = Date.now();
    const dayKey = new Date().toISOString().slice(0, 10);

    const outcome = await withDbTransaction((db) => {
      const video = db.videos.find((v) => v.id === id && v.status === 'PUBLISHED');
      if (!video) return {error: 'Video not found.', status: 404 as const};

      // Update viewer watch history even if view already counted recently
      if (user) {
        const uDoc = db.users.find((u) => u.id === user.id);
        if (uDoc) {
          const rest = (uDoc.watchHistory || []).filter((h) => h.videoId !== video.id);
          uDoc.watchHistory = [
            {
              videoId: video.id,
              title: video.title,
              thumbnailUrl: video.thumbnailUrl,
              duration: video.duration,
              watchedAt: new Date().toISOString(),
            },
            ...rest,
          ].slice(0, 40);
        }
      }

      const recent = db.views.find(
        (v) =>
          v.videoId === video.id &&
          (v.userId === viewerId || v.sessionHash === sessionHash) &&
          nowMs - new Date(v.createdAt).getTime() < VIEW_DEDUP_MS
      );
      if (recent) {
        return {counted: false, views: video.views};
      }

      db.views.unshift({
        id: createId('vw'),
        videoId: video.id,
        userId: viewerId,
        sessionHash,
        watchSeconds: Math.round(watchSeconds),
        dayKey,
        createdAt: new Date().toISOString(),
      });
      if (db.views.length > 50000) db.views = db.views.slice(0, 50000);
      video.views = (video.views || 0) + 1;
      return {counted: true, views: video.views};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 404).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  // ---------- LIKES, FAVORITES & COMMENTS ----------
  router.post('/stream/videos/:id/like', requireUser, async (req: AuthedReq, res) => {
    const user = req.authUser!;
    const videoId = String(req.params.id);
    const outcome = await withDbTransaction((db) => {
      const video = db.videos.find((v) => v.id === videoId && v.status === 'PUBLISHED');
      if (!video) return {error: 'Video not found.', status: 404 as const};
      const existingIdx = db.likes.findIndex((l) => l.videoId === videoId && l.userId === user.id);
      let likedByMe = false;
      if (existingIdx === -1) {
        db.likes.unshift({
          id: createId('lk'),
          videoId,
          userId: user.id,
          createdAt: new Date().toISOString(),
        });
        likedByMe = true;
      } else {
        db.likes.splice(existingIdx, 1);
      }
      video.likesCount = db.likes.filter((l) => l.videoId === videoId).length;
      return {likedByMe, likesCount: video.likesCount};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  router.post('/stream/videos/:id/favorite', requireUser, async (req: AuthedReq, res) => {
    const user = req.authUser!;
    const videoId = String(req.params.id);
    const outcome = await withDbTransaction((db) => {
      const video = db.videos.find((v) => v.id === videoId && v.status === 'PUBLISHED');
      if (!video) return {error: 'Video not found.', status: 404 as const};
      const idx = db.favorites.findIndex((f) => f.videoId === videoId && f.userId === user.id);
      let favoritedByMe = false;
      if (idx === -1) {
        db.favorites.unshift({
          id: createId('fav'),
          videoId,
          userId: user.id,
          createdAt: new Date().toISOString(),
        });
        favoritedByMe = true;
      } else {
        db.favorites.splice(idx, 1);
      }
      return {favoritedByMe};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  router.post('/stream/videos/:id/comments', requireUser, async (req: AuthedReq, res) => {
    const user = req.authUser!;
    const videoId = String(req.params.id);
    const content = sanitizeText(req.body?.content, 1000);
    const parentId = req.body?.parentId ? sanitizeText(req.body.parentId, 80) : null;
    if (!content) {
      res.status(400).json({error: 'Comment cannot be empty.'});
      return;
    }

    const outcome = await withDbTransaction((db) => {
      const video = db.videos.find((v) => v.id === videoId && v.status === 'PUBLISHED');
      if (!video) return {error: 'Video not found.', status: 404 as const};
      if (parentId && !db.comments.some((c) => c.id === parentId && c.videoId === videoId)) {
        return {error: 'Parent comment not found.', status: 404 as const};
      }
      const comment: CommentDoc = {
        id: createId('cmt'),
        postId: '',
        videoId,
        parentId,
        userId: user.id,
        authorName: user.name,
        authorCode: user.userCode,
        authorAvatar: user.avatarUrl || '',
        authorRole: user.role,
        content,
        likes: [],
        createdAt: new Date().toISOString(),
      };
      db.comments.push(comment);
      video.commentsCount = db.comments.filter((c) => c.videoId === videoId).length;
      return {comment: {...comment, likesCount: 0, likedByMe: false}, commentsCount: video.commentsCount};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.status(201).json(outcome);
  });

  router.delete('/stream/comments/:id', requireUser, async (req: AuthedReq, res) => {
    const user = req.authUser!;
    const id = String(req.params.id);
    const outcome = await withDbTransaction((db) => {
      const comment = db.comments.find((c) => c.id === id);
      if (!comment) return {error: 'Comment not found.', status: 404 as const};
      const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
      if (comment.userId !== user.id && !isAdmin) {
        return {error: 'You can only delete your own comments.', status: 403 as const};
      }
      db.comments = db.comments.filter((c) => c.id !== id && c.parentId !== id);
      if (comment.videoId) {
        const video = db.videos.find((v) => v.id === comment.videoId);
        if (video) video.commentsCount = db.comments.filter((c) => c.videoId === comment.videoId).length;
      }
      if (comment.postId) {
        const post = db.posts.find((p) => p.id === comment.postId);
        if (post) post.commentsCount = db.comments.filter((c) => c.postId === comment.postId).length;
      }
      if (isAdmin && comment.userId !== user.id) {
        pushAdminLog(db, user, 'COMMENT_DELETED', 'COMMENT', id, `Removed comment by ${comment.authorName}.`);
      }
      return {ok: true};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  // ---------- USER LIBRARY (History, Liked, Favorites, Comments) ----------
  router.get('/me/library', requireUser, (req: AuthedReq, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const uDoc = db.users.find((u) => u.id === user.id) || user;
    const likedIds = new Set(db.likes.filter((l) => l.userId === user.id).map((l) => l.videoId));
    const favIds = new Set(db.favorites.filter((f) => f.userId === user.id).map((f) => f.videoId));

    const likedVideos = db.videos
      .filter((v) => likedIds.has(v.id) && v.status === 'PUBLISHED')
      .map((v) => toPublicVideo(v, db, user));
    const savedVideos = db.videos
      .filter((v) => favIds.has(v.id) && v.status === 'PUBLISHED')
      .map((v) => toPublicVideo(v, db, user));
    const comments = db.comments
      .filter((c) => c.userId === user.id)
      .slice(-50)
      .reverse()
      .map((c) => {
        const v = c.videoId ? db.videos.find((vid) => vid.id === c.videoId) : null;
        return {...c, videoTitle: v?.title || ''};
      });

    res.json({
      watchHistory: uDoc.watchHistory || [],
      likedVideos,
      savedVideos,
      comments,
    });
  });

  // ---------- PUBLIC REPORTS & COPYRIGHT / TAKEDOWN WORKFLOW ----------
  router.post('/stream/reports', optionalAuth, async (req: AuthedReq, res) => {
    const user = req.authUser;
    const targetType = String(req.body?.targetType || 'VIDEO');
    const reportKind = String(req.body?.reportKind || 'INAPPROPRIATE');
    const targetId = sanitizeText(req.body?.targetId, 120);
    const reason = sanitizeText(req.body?.reason, 160);
    const details = sanitizeText(req.body?.details, 1000);
    const reporterEmail = sanitizeText(req.body?.reporterEmail || user?.email || '', 120);
    const ownershipStatement = sanitizeText(req.body?.ownershipStatement, 500);

    if (!['POST', 'COMMENT', 'VIDEO', 'USER'].includes(targetType) || !targetId || !reason) {
      res.status(400).json({error: 'Provide report target and reason.'});
      return;
    }

    const report = await withDbTransaction((db) => {
      const doc = {
        id: createId('rep'),
        reporterId: user?.id || 'guest',
        reporterName: user?.name || 'Anonymous Visitor',
        reporterEmail,
        reportKind: ['INAPPROPRIATE', 'COPYRIGHT', 'NON_CONSENSUAL', 'UNDERAGE_SAFETY', 'OTHER'].includes(reportKind)
          ? (reportKind as 'INAPPROPRIATE' | 'COPYRIGHT' | 'NON_CONSENSUAL' | 'UNDERAGE_SAFETY' | 'OTHER')
          : 'INAPPROPRIATE',
        targetType: targetType as 'POST' | 'COMMENT' | 'VIDEO' | 'USER',
        targetId,
        reason,
        details,
        ownershipStatement,
        status: 'OPEN' as const,
        reviewedBy: null,
        adminNote: '',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
      };
      db.reports.unshift(doc);
      return doc;
    });

    res.status(201).json({
      report,
      message: 'Report received and queued for immediate moderation review.',
    });
  });

  // ---------- 15-SECTION ADMIN DASHBOARD API ----------
  router.get('/admin/dashboard', requireAdmin, (_req, res) => {
    const db = loadDb();
    const today = new Date().toISOString().slice(0, 10);
    const registeredUsers = db.users.filter((u) => !u.isGuest).length;
    const guestUsers = db.users.filter((u) => u.isGuest).length;
    const publishedVideos = db.videos.filter((v) => v.status === 'PUBLISHED').length;
    const premiumVideos = db.videos.filter((v) => v.isPremium || v.accessType === 'PREMIUM').length;
    const totalViews = db.videos.reduce((sum, v) => sum + (v.views || 0), 0);
    const viewsToday = db.views.filter((v) => v.dayKey === today).length;
    const totalLikes = db.likes.length;
    const totalComments = db.comments.length;
    const pendingReports = db.reports.filter((r) => r.status === 'OPEN' || r.status === 'REVIEWING').length;

    // 7-day daily views chart series
    const chartDays: {day: string; label: string; views: number}[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const dayKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', {weekday: 'short'});
      chartDays.push({
        day: dayKey,
        label,
        views: db.views.filter((v) => v.dayKey === dayKey).length,
      });
    }

    res.json({
      stats: {
        registeredUsers,
        guestUsers,
        totalVideos: db.videos.length,
        publishedVideos,
        premiumVideos,
        totalViews,
        viewsToday,
        totalLikes,
        totalComments,
        pendingReports,
      },
      chartDays,
      recentLogs: db.admin_logs.slice(0, 12),
    });
  });

  // Categories CRUD
  router.get('/admin/categories', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({categories: [...db.categories].sort((a, b) => a.order - b.order)});
  });

  router.post('/admin/categories', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const name = sanitizeText(req.body?.name, 50);
    const description = sanitizeText(req.body?.description, 240);
    const thumbnailUrl = sanitizeUrl(req.body?.thumbnailUrl);
    if (!name) {
      res.status(400).json({error: 'Category name is required.'});
      return;
    }
    const outcome = await withDbTransaction((db) => {
      if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        return {error: 'Category already exists.', status: 409 as const};
      }
      const cat = {
        id: createId('cat'),
        name,
        slug: generateSlug(name),
        description,
        thumbnailUrl,
        order: db.categories.length,
        createdAt: new Date().toISOString(),
      };
      db.categories.push(cat);
      pushAdminLog(db, actor, 'CATEGORY_CREATED', 'CATEGORY', cat.id, `Created category "${name}".`);
      return {category: cat};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.status(201).json(outcome);
  });

  router.delete('/admin/categories/:id', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    await withDbTransaction((db) => {
      const cat = db.categories.find((c) => c.id === id);
      if (!cat) return;
      db.categories = db.categories.filter((c) => c.id !== id);
      pushAdminLog(db, actor, 'CATEGORY_DELETED', 'CATEGORY', id, `Deleted category "${cat.name}".`);
    });
    res.json({ok: true});
  });

  // Enhanced Video Management (supports full metadata: HD, Premium, Featured, Access Type, Consent)
  router.post('/admin/stream/videos', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const title = sanitizeText(req.body?.title, 160);
    const description = sanitizeText(req.body?.description, 2000);
    const videoUrl = sanitizeUrl(req.body?.videoUrl);
    const thumbnailUrl = sanitizeUrl(req.body?.thumbnailUrl);
    const category = sanitizeText(req.body?.category || 'General', 50);
    const categoryId = req.body?.categoryId ? sanitizeText(req.body.categoryId, 60) : null;
    const duration = sanitizeText(req.body?.duration || '00:00', 20);
    const isHD = Boolean(req.body?.isHD ?? true);
    const isPremium = Boolean(req.body?.isPremium);
    const isFeatured = Boolean(req.body?.isFeatured);
    const rawAccess = String(req.body?.accessType || (isPremium ? 'PREMIUM' : 'FREE'));
    const accessType: VideoAccessType = ['FREE', 'PREMIUM', 'MEMBERSHIP'].includes(rawAccess)
      ? (rawAccess as VideoAccessType)
      : 'FREE';
    const optionalPreRollAdEnabled = Boolean(req.body?.optionalPreRollAdEnabled);
    const consentConfirmed = Boolean(req.body?.consentConfirmed);
    const sourceType = req.body?.sourceType === 'UPLOAD' ? 'UPLOAD' : 'URL';
    const status = req.body?.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    const tags = Array.isArray(req.body?.tags)
      ? req.body.tags.map((t: unknown) => sanitizeText(t, 28)).filter(Boolean).slice(0, 12)
      : String(req.body?.tags || '')
          .split(',')
          .map((t) => sanitizeText(t, 28))
          .filter(Boolean)
          .slice(0, 12);

    if (!title || !videoUrl) {
      res.status(400).json({error: 'Provide video title and a valid authorized video URL or upload.'});
      return;
    }
    if (!consentConfirmed) {
      res.status(400).json({
        error: 'Confirm content authorization, legal compliance, and adult consent verification before publishing.',
      });
      return;
    }

    const video = await withDbTransaction((db) => {
      const now = new Date().toISOString();
      const doc: VideoDoc = {
        id: createId('vid'),
        title,
        description,
        thumbnailUrl,
        videoUrl,
        sourceType,
        category,
        categoryId,
        tags,
        duration,
        isHD,
        isPremium: isPremium || accessType === 'PREMIUM',
        isFeatured,
        accessType,
        optionalPreRollAdEnabled,
        consentConfirmed: true,
        status,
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
          title: isFeatured ? 'New Featured Video' : 'New Video Published',
          message: title,
          linkTab: 'home',
        });
      }
      pushAdminLog(
        db,
        actor,
        'VIDEO_PUBLISHED',
        'VIDEO',
        doc.id,
        `Added video "${title}" (${accessType}, ${status}${isFeatured ? ', Featured' : ''}).`
      );
      return doc;
    });

    res.status(201).json({video});
  });

  router.patch('/admin/stream/videos/:id', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const outcome = await withDbTransaction((db) => {
      const video = db.videos.find((v) => v.id === id);
      if (!video) return {error: 'Video not found.', status: 404 as const};
      if (req.body?.title !== undefined) video.title = sanitizeText(req.body.title, 160);
      if (req.body?.description !== undefined) video.description = sanitizeText(req.body.description, 2000);
      if (req.body?.category !== undefined) video.category = sanitizeText(req.body.category, 50);
      if (req.body?.duration !== undefined) video.duration = sanitizeText(req.body.duration, 20);
      if (req.body?.thumbnailUrl !== undefined) video.thumbnailUrl = sanitizeUrl(req.body.thumbnailUrl);
      if (req.body?.videoUrl !== undefined) {
        const clean = sanitizeUrl(req.body.videoUrl);
        if (clean) video.videoUrl = clean;
      }
      if (typeof req.body?.isHD === 'boolean') video.isHD = req.body.isHD;
      if (typeof req.body?.isPremium === 'boolean') video.isPremium = req.body.isPremium;
      if (typeof req.body?.isFeatured === 'boolean') video.isFeatured = req.body.isFeatured;
      if (typeof req.body?.optionalPreRollAdEnabled === 'boolean') {
        video.optionalPreRollAdEnabled = req.body.optionalPreRollAdEnabled;
      }
      if (req.body?.accessType && ['FREE', 'PREMIUM', 'MEMBERSHIP'].includes(String(req.body.accessType))) {
        video.accessType = req.body.accessType as VideoAccessType;
        video.isPremium = video.accessType === 'PREMIUM';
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

  // Admin Comments Management
  router.get('/admin/comments', requireAdmin, (_req, res) => {
    const db = loadDb();
    const list = db.comments
      .slice(-200)
      .reverse()
      .map((c) => ({
        ...c,
        videoTitle: c.videoId ? db.videos.find((v) => v.id === c.videoId)?.title || 'Deleted video' : '',
        postTitle: c.postId ? db.posts.find((p) => p.id === c.postId)?.title || '' : '',
      }));
    res.json({comments: list});
  });

  // Admin Likes & Views Analytics
  router.get('/admin/analytics', requireAdmin, (_req, res) => {
    const db = loadDb();
    const topVideos = [...db.videos]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 15)
      .map((v) => ({
        id: v.id,
        title: v.title,
        category: v.category,
        views: v.views || 0,
        likesCount: v.likesCount || db.likes.filter((l) => l.videoId === v.id).length,
        commentsCount: v.commentsCount || db.comments.filter((c) => c.videoId === v.id).length,
        isPremium: v.isPremium,
      }));

    const categoryBreakdown = db.categories.map((c) => {
      const vids = db.videos.filter((v) => v.category.toLowerCase() === c.name.toLowerCase());
      return {
        name: c.name,
        videos: vids.length,
        views: vids.reduce((s, v) => s + (v.views || 0), 0),
        likes: vids.reduce((s, v) => s + (v.likesCount || 0), 0),
      };
    });

    const days: {day: string; views: number}[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const dayKey = d.toISOString().slice(0, 10);
      days.push({day: dayKey, views: db.views.filter((v) => v.dayKey === dayKey).length});
    }

    res.json({topVideos, categoryBreakdown, days});
  });

  // Adsterra Advertisement Management
  router.get('/admin/ads', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({ads: [...db.advertisements].sort((a, b) => a.order - b.order)});
  });

  router.post('/admin/ads', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const name = sanitizeText(req.body?.name, 80);
    const rawType = String(req.body?.type || 'BANNER');
    const rawPlacement = String(req.body?.placement || 'HOME_TOP');
    const type: AdType = ['BANNER', 'NATIVE', 'SOCIAL_BAR', 'POPUNDER', 'SMARTLINK'].includes(rawType)
      ? (rawType as AdType)
      : 'BANNER';
    const placement: AdPlacement = [
      'HOME_TOP',
      'BETWEEN_SECTIONS',
      'VIDEO_DETAIL',
      'SIDEBAR',
      'FOOTER',
    ].includes(rawPlacement)
      ? (rawPlacement as AdPlacement)
      : 'HOME_TOP';
    // Only authenticated Admins can save isolated Adsterra publisher snippets
    const code = String(req.body?.code || '').slice(0, 15000);
    const smartlinkUrl = sanitizeUrl(req.body?.smartlinkUrl);
    const enabled = Boolean(req.body?.enabled ?? true);
    const showDesktop = Boolean(req.body?.showDesktop ?? true);
    const showMobile = Boolean(req.body?.showMobile ?? true);
    const order = Math.max(0, Math.floor(Number(req.body?.order || 0)));

    if (!name) {
      res.status(400).json({error: 'Ad placement name is required.'});
      return;
    }

    const ad: AdvertisementDoc = await withDbTransaction((db) => {
      const doc: AdvertisementDoc = {
        id: createId('ad'),
        name,
        type,
        placement,
        code,
        smartlinkUrl,
        enabled,
        showDesktop,
        showMobile,
        order,
        updatedAt: new Date().toISOString(),
      };
      db.advertisements.push(doc);
      pushAdminLog(db, actor, 'AD_CREATED', 'ADVERTISEMENT', doc.id, `Added ${type} ad "${name}" at ${placement}.`);
      return doc;
    });

    res.status(201).json({ad});
  });

  router.patch('/admin/ads/:id', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const outcome = await withDbTransaction((db) => {
      const ad = db.advertisements.find((a) => a.id === id);
      if (!ad) return {error: 'Ad unit not found.', status: 404 as const};
      if (req.body?.name !== undefined) ad.name = sanitizeText(req.body.name, 80);
      if (req.body?.type && ['BANNER', 'NATIVE', 'SOCIAL_BAR', 'POPUNDER', 'SMARTLINK'].includes(String(req.body.type))) {
        ad.type = req.body.type as AdType;
      }
      if (
        req.body?.placement &&
        ['HOME_TOP', 'BETWEEN_SECTIONS', 'VIDEO_DETAIL', 'SIDEBAR', 'FOOTER'].includes(String(req.body.placement))
      ) {
        ad.placement = req.body.placement as AdPlacement;
      }
      if (req.body?.code !== undefined) ad.code = String(req.body.code).slice(0, 15000);
      if (req.body?.smartlinkUrl !== undefined) ad.smartlinkUrl = sanitizeUrl(req.body.smartlinkUrl);
      if (typeof req.body?.enabled === 'boolean') ad.enabled = req.body.enabled;
      if (typeof req.body?.showDesktop === 'boolean') ad.showDesktop = req.body.showDesktop;
      if (typeof req.body?.showMobile === 'boolean') ad.showMobile = req.body.showMobile;
      if (req.body?.order !== undefined) ad.order = Math.max(0, Math.floor(Number(req.body.order || 0)));
      ad.updatedAt = new Date().toISOString();
      pushAdminLog(db, actor, 'AD_UPDATED', 'ADVERTISEMENT', ad.id, `Updated ad unit "${ad.name}" (enabled=${ad.enabled}).`);
      return {ad};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  router.delete('/admin/ads/:id', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    await withDbTransaction((db) => {
      const ad = db.advertisements.find((a) => a.id === id);
      if (!ad) return;
      db.advertisements = db.advertisements.filter((a) => a.id !== id);
      pushAdminLog(db, actor, 'AD_DELETED', 'ADVERTISEMENT', id, `Deleted ad unit "${ad.name}".`);
    });
    res.json({ok: true});
  });

  // Homepage Banners CRUD
  router.get('/admin/banners', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({banners: [...db.homepage_banners].sort((a, b) => a.order - b.order)});
  });

  router.post('/admin/banners', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const title = sanitizeText(req.body?.title, 120);
    const subtitle = sanitizeText(req.body?.subtitle, 240);
    const imageUrl = sanitizeUrl(req.body?.imageUrl);
    const ctaLabel = sanitizeText(req.body?.ctaLabel || 'Explore Now', 40);
    const ctaUrl = sanitizeUrl(req.body?.ctaUrl);
    const placement = req.body?.placement === 'SLIDER' ? 'SLIDER' : 'PROMO';

    if (!title) {
      res.status(400).json({error: 'Banner title is required.'});
      return;
    }
    const banner = await withDbTransaction((db) => {
      const doc = {
        id: createId('bnr'),
        title,
        subtitle,
        imageUrl,
        ctaLabel,
        ctaUrl,
        placement: placement as 'PROMO' | 'SLIDER',
        enabled: true,
        order: db.homepage_banners.length,
        createdAt: new Date().toISOString(),
      };
      db.homepage_banners.push(doc);
      pushAdminLog(db, actor, 'BANNER_CREATED', 'BANNER', doc.id, `Created banner "${title}".`);
      return doc;
    });
    res.status(201).json({banner});
  });

  router.patch('/admin/banners/:id', requireAdmin, async (req: AuthedReq, res) => {
    const id = String(req.params.id);
    const outcome = await withDbTransaction((db) => {
      const b = db.homepage_banners.find((item) => item.id === id);
      if (!b) return {error: 'Banner not found.', status: 404 as const};
      if (typeof req.body?.enabled === 'boolean') b.enabled = req.body.enabled;
      if (req.body?.title !== undefined) b.title = sanitizeText(req.body.title, 120);
      return {banner: b};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 404).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  router.delete('/admin/banners/:id', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    await withDbTransaction((db) => {
      db.homepage_banners = db.homepage_banners.filter((b) => b.id !== id);
      pushAdminLog(db, actor, 'BANNER_DELETED', 'BANNER', id, 'Deleted homepage banner.');
    });
    res.json({ok: true});
  });

  // Premium Membership Management
  router.post('/admin/users/:id/membership', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const targetId = String(req.params.id);
    const rawTier = String(req.body?.membershipTier || 'FREE');
    const membershipTier: MembershipTier = ['FREE', 'MEMBER', 'PREMIUM'].includes(rawTier)
      ? (rawTier as MembershipTier)
      : 'FREE';
    const days = Number(req.body?.days || 30);

    const outcome = await withDbTransaction((db) => {
      const target = db.users.find((u) => u.id === targetId);
      if (!target) return {error: 'User not found.', status: 404 as const};
      target.membershipTier = membershipTier;
      target.membershipExpiresAt =
        membershipTier === 'PREMIUM' && days > 0
          ? new Date(Date.now() + days * 86400000).toISOString()
          : null;
      target.updatedAt = new Date().toISOString();
      pushAdminLog(
        db,
        actor,
        'MEMBERSHIP_UPDATED',
        'USER',
        target.id,
        `Set ${target.name} membership tier to ${membershipTier}${membershipTier === 'PREMIUM' ? ` (${days}d)` : ''}.`
      );
      pushNotification(db, {
        userId: target.id,
        type: 'SYSTEM',
        title: membershipTier === 'PREMIUM' ? 'Premium Access Activated' : 'Membership Updated',
        message:
          membershipTier === 'PREMIUM'
            ? `Your account now has Premium streaming access for ${days} days.`
            : `Your membership tier has been updated to ${membershipTier}.`,
        linkTab: 'premium',
      });
      return {user: toSafeUser(target)};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  // Extended website settings patch
  router.patch('/admin/stream/settings', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const settings = await withDbTransaction((db) => {
      const s = db.app_settings;
      if (req.body?.appName !== undefined) s.appName = sanitizeText(req.body.appName, 80) || 'POM POM GROUP';
      if (req.body?.tagline !== undefined) s.tagline = sanitizeText(req.body.tagline, 160);
      if (req.body?.supportEmail !== undefined) s.supportEmail = sanitizeText(req.body.supportEmail, 120);
      if (req.body?.supportContact !== undefined) s.supportContact = sanitizeText(req.body.supportContact, 60);
      if (req.body?.dmcaContactEmail !== undefined) s.dmcaContactEmail = sanitizeText(req.body.dmcaContactEmail, 120);
      if (req.body?.aboutText !== undefined) s.aboutText = sanitizeText(req.body.aboutText, 2500);
      if (req.body?.privacyPolicyText !== undefined) s.privacyPolicyText = sanitizeText(req.body.privacyPolicyText, 4000);
      if (req.body?.termsOfServiceText !== undefined) s.termsOfServiceText = sanitizeText(req.body.termsOfServiceText, 4000);
      if (req.body?.announcementsBanner !== undefined) s.announcementsBanner = sanitizeText(req.body.announcementsBanner, 280);
      if (typeof req.body?.optionalPreRollAds === 'boolean') s.optionalPreRollAds = req.body.optionalPreRollAds;
      if (typeof req.body?.ageGateEnabled === 'boolean') s.ageGateEnabled = req.body.ageGateEnabled;
      if (typeof req.body?.guestBrowsingEnabled === 'boolean') s.guestBrowsingEnabled = req.body.guestBrowsingEnabled;
      if (typeof req.body?.registrationOpen === 'boolean') s.registrationOpen = req.body.registrationOpen;
      if (req.body?.defaultVideoAccess && ['FREE', 'PREMIUM', 'MEMBERSHIP'].includes(String(req.body.defaultVideoAccess))) {
        s.defaultVideoAccess = req.body.defaultVideoAccess as VideoAccessType;
      }
      s.updatedAt = new Date().toISOString();
      pushAdminLog(db, actor, 'WEBSITE_SETTINGS_UPDATED', 'APP_SETTINGS', 'global', 'Updated streaming & legal website settings.');
      return s;
    });
    res.json({settings});
  });

  // Takedown report action (allows removing offending video directly)
  router.post('/admin/reports/:id/moderate', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const status = String(req.body?.status || 'REVIEWING');
    const adminNote = sanitizeText(req.body?.adminNote, 400);
    const removeTarget = Boolean(req.body?.removeTarget);

    if (!['OPEN', 'REVIEWING', 'RESOLVED', 'REMOVED', 'DISMISSED'].includes(status)) {
      res.status(400).json({error: 'Invalid moderation status.'});
      return;
    }

    const outcome = await withDbTransaction((db) => {
      const report = db.reports.find((r) => r.id === id);
      if (!report) return {error: 'Report not found.', status: 404 as const};
      report.status = status as 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'REMOVED' | 'DISMISSED';
      report.adminNote = adminNote;
      report.reviewedBy = actor.id;
      report.reviewedAt = new Date().toISOString();

      if (removeTarget && report.targetType === 'VIDEO') {
        const video = db.videos.find((v) => v.id === report.targetId);
        if (video) {
          video.status = 'DRAFT';
          report.status = 'REMOVED';
          pushAdminLog(db, actor, 'VIDEO_TAKEDOWN', 'VIDEO', video.id, `Unpublished video "${video.title}" via report ${id}.`);
        }
      }
      pushAdminLog(db, actor, `REPORT_${report.status}`, 'REPORT', report.id, `Updated report status to ${report.status}.`);
      return {report};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 404).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  return router;
}
