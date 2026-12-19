import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type {Request, Response, NextFunction} from 'express';
import {
  VIDEO_UPLOADS_DIR,
  createId,
  loadDb,
  pushAdminLog,
  pushNotification,
  withDbTransaction,
} from './db.ts';
import {
  parseCookies,
  sanitizeText,
  sanitizeUrl,
  sha256,
} from './security.ts';
import type {
  DatabaseSchema,
  PartAccessMethod,
  PartUnlockDoc,
  UnlockStepConfig,
  UserDoc,
  VideoPartDoc,
} from './types.ts';

const SESSION_COOKIE_NAME = 'pompom_session';
const DOWNLOAD_TOKEN_SECRET = process.env.DOWNLOAD_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');

interface AuthedReq extends Request {
  authUser?: UserDoc;
  authTokenHash?: string;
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
    res.status(401).json({error: 'Session required. Refresh or sign in to continue.'});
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

function hasActivePremium(user: UserDoc | undefined): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') return true;
  if (user.membershipTier !== 'PREMIUM') return false;
  if (!user.membershipExpiresAt) return true;
  return new Date(user.membershipExpiresAt).getTime() > Date.now();
}

function isRecordActive(rec: PartUnlockDoc | undefined): boolean {
  if (!rec || rec.status !== 'UNLOCKED') return false;
  if (rec.revokedAt) return false;
  if (rec.expiresAt && new Date(rec.expiresAt).getTime() <= Date.now()) return false;
  return true;
}

function computeRemainingSeconds(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

function buildDefaultSteps(count: number, method: PartAccessMethod): UnlockStepConfig[] {
  const safeCount = Math.min(8, Math.max(1, count));
  const steps: UnlockStepConfig[] = [];
  for (let i = 1; i <= safeCount; i++) {
    steps.push({
      stepNumber: i,
      title:
        method === 'APPROVED_REWARD'
          ? `Verified Partner Step ${i}`
          : `Approval Step ${i}`,
      description:
        method === 'APPROVED_REWARD'
          ? 'Completed only via signed server-side callback from an approved incentivized-traffic provider.'
          : 'Requires administrator verification and manual approval.',
      providerName: method === 'APPROVED_REWARD' ? 'Approved Reward Provider' : 'Admin Review',
      verificationType: method === 'APPROVED_REWARD' ? 'SIGNED_CALLBACK' : 'ADMIN_APPROVAL',
      callbackUrlHint: '/api/multipart/reward-callback',
    });
  }
  return steps;
}

function evaluatePartAccess(
  part: VideoPartDoc,
  user: UserDoc | undefined,
  db: DatabaseSchema
): {
  unlocked: boolean;
  status: string;
  record: PartUnlockDoc | null;
  completedSteps: number[];
  requiredSteps: number;
  remainingSeconds: number | null;
  expiresAt: string | null;
  reason: string | null;
} {
  if (user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN')) {
    return {
      unlocked: true,
      status: 'UNLOCKED',
      record: null,
      completedSteps: Array.from({length: part.requiredSteps}, (_, idx) => idx + 1),
      requiredSteps: part.requiredSteps,
      remainingSeconds: null,
      expiresAt: null,
      reason: null,
    };
  }

  if (part.accessMethod === 'FREE') {
    return {
      unlocked: true,
      status: 'UNLOCKED',
      record: null,
      completedSteps: [],
      requiredSteps: 0,
      remainingSeconds: null,
      expiresAt: null,
      reason: null,
    };
  }

  if (part.accessMethod === 'PREMIUM') {
    if (hasActivePremium(user)) {
      return {
        unlocked: true,
        status: 'UNLOCKED',
        record: null,
        completedSteps: [],
        requiredSteps: 0,
        remainingSeconds: computeRemainingSeconds(user?.membershipExpiresAt || null),
        expiresAt: user?.membershipExpiresAt || null,
        reason: null,
      };
    }
    return {
      unlocked: false,
      status: 'LOCKED',
      record: null,
      completedSteps: [],
      requiredSteps: 1,
      remainingSeconds: null,
      expiresAt: null,
      reason: 'Active Premium membership is required to unlock this part.',
    };
  }

  // ADMIN_APPROVED or APPROVED_REWARD -> must check DB record
  const rec = user
    ? db.part_unlocks.find((r) => r.partId === part.id && r.userId === user.id) || null
    : null;

  if (rec) {
    if (rec.revokedAt || rec.status === 'REVOKED') {
      return {
        unlocked: false,
        status: 'REVOKED',
        record: rec,
        completedSteps: rec.completedSteps || [],
        requiredSteps: rec.requiredSteps || part.requiredSteps,
        remainingSeconds: null,
        expiresAt: null,
        reason: 'Access to this part was revoked by an administrator.',
      };
    }
    if (rec.status === 'UNLOCKED') {
      if (rec.expiresAt && new Date(rec.expiresAt).getTime() <= Date.now()) {
        return {
          unlocked: false,
          status: 'EXPIRED',
          record: rec,
          completedSteps: rec.completedSteps || [],
          requiredSteps: rec.requiredSteps || part.requiredSteps,
          remainingSeconds: 0,
          expiresAt: rec.expiresAt,
          reason: 'Your previous access window expired. Request unlock again.',
        };
      }
      return {
        unlocked: true,
        status: 'UNLOCKED',
        record: rec,
        completedSteps: rec.completedSteps || [],
        requiredSteps: rec.requiredSteps || part.requiredSteps,
        remainingSeconds: computeRemainingSeconds(rec.expiresAt),
        expiresAt: rec.expiresAt,
        reason: null,
      };
    }
    return {
      unlocked: false,
      status: rec.status,
      record: rec,
      completedSteps: rec.completedSteps || [],
      requiredSteps: rec.requiredSteps || part.requiredSteps,
      remainingSeconds: null,
      expiresAt: null,
      reason:
        rec.status === 'PENDING_APPROVAL'
          ? 'Your unlock request is awaiting administrator approval.'
          : 'Complete all server-verified unlock steps to access this part.',
    };
  }

  return {
    unlocked: false,
    status: 'LOCKED',
    record: null,
    completedSteps: [],
    requiredSteps: part.accessMethod === 'ADMIN_APPROVED' ? 1 : part.requiredSteps,
    remainingSeconds: null,
    expiresAt: null,
    reason:
      part.accessMethod === 'ADMIN_APPROVED'
        ? 'Request admin approval to unlock this video part.'
        : 'Complete verified sponsor/reward steps to unlock this video part.',
  };
}

function signDownloadToken(payload: {
  partId: string;
  userId: string;
  filename: string;
  exp: number;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', DOWNLOAD_TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyDownloadToken(
  token: string
): {partId: string; userId: string; filename: string; exp: number} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', DOWNLOAD_TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizePartForClient(part: VideoPartDoc, db: DatabaseSchema, user: UserDoc | undefined) {
  const access = evaluatePartAccess(part, user, db);
  return {
    id: part.id,
    videoId: part.videoId,
    partNumber: part.partNumber,
    title: part.title,
    thumbnailUrl: part.thumbnailUrl,
    quality: part.quality,
    duration: part.duration,
    enabled: part.enabled,
    published: part.published,
    accessMethod: part.accessMethod,
    accessDurationHours: part.accessDurationHours,
    requiredSteps: access.requiredSteps,
    stepsConfig:
      part.stepsConfig && part.stepsConfig.length > 0
        ? part.stepsConfig
        : buildDefaultSteps(access.requiredSteps || 1, part.accessMethod),
    rewardProviderNote: part.rewardProviderNote,
    views: part.views || 0,
    downloadsCount: part.downloadsCount || 0,
    unlocksCount: part.unlocksCount || 0,
    // Security: NEVER expose stream or download URLs when locked
    videoUrl: access.unlocked ? part.videoUrl : '',
    hasDownload: Boolean(part.downloadUrl || part.videoUrl),
    unlocked: access.unlocked,
    accessStatus: access.status,
    completedSteps: access.completedSteps,
    progressLabel: `${access.completedSteps.length}/${access.requiredSteps || 0}`,
    expiresAt: access.expiresAt,
    remainingSeconds: access.remainingSeconds,
    lockReason: access.reason,
    unlockRecordId: access.record?.id || null,
    nonceToken: !access.unlocked && access.record ? access.record.nonceToken : null,
  };
}

export function createMultipartRouter(): express.Router {
  const router = express.Router();

  // ---------- COMMENT LIKE / UNLIKE ----------
  router.post('/stream/comments/:id/like', requireUser, async (req: AuthedReq, res) => {
    const user = req.authUser!;
    const commentId = String(req.params.id);
    const outcome = await withDbTransaction((db) => {
      const comment = db.comments.find((c) => c.id === commentId);
      if (!comment) return {error: 'Comment not found.', status: 404 as const};
      if (!Array.isArray(comment.likes)) comment.likes = [];
      const idx = comment.likes.indexOf(user.id);
      let likedByMe = false;
      if (idx === -1) {
        comment.likes.push(user.id);
        likedByMe = true;
      } else {
        comment.likes.splice(idx, 1);
      }
      return {likedByMe, likesCount: comment.likes.length};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 404).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  // ---------- PUBLIC MULTI-PART VIDEO DETAILS ----------
  router.get('/multipart/videos/:videoId', optionalAuth, (req: AuthedReq, res) => {
    const db = loadDb();
    const user = req.authUser;
    const videoId = String(req.params.videoId);
    const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
    const video = db.videos.find((v) => v.id === videoId && (v.status === 'PUBLISHED' || isAdmin));
    if (!video) {
      res.status(404).json({error: 'Video not found.'});
      return;
    }

    const parts = db.video_parts
      .filter((p) => p.videoId === video.id && (isAdmin || (p.enabled && p.published)))
      .sort((a, b) => a.partNumber - b.partNumber)
      .map((p) => sanitizePartForClient(p, db, user));

    const comments = db.comments
      .filter((c) => c.videoId === video.id)
      .map((c) => ({
        ...c,
        likesCount: Array.isArray(c.likes) ? c.likes.length : 0,
        likedByMe: user && Array.isArray(c.likes) ? c.likes.includes(user.id) : false,
      }));

    const likesCount = Math.max(video.likesCount || 0, db.likes.filter((l) => l.videoId === video.id).length);
    const downloadsFromParts = parts.reduce((sum, p) => sum + (p.downloadsCount || 0), 0);
    const downloadsCount = Math.max(video.downloadsCount || 0, downloadsFromParts);

    res.json({
      video: {
        id: video.id,
        title: video.title,
        description: video.description,
        thumbnailUrl: video.thumbnailUrl,
        category: video.category,
        duration: video.duration,
        isHD: video.isHD,
        isPremium: video.isPremium,
        accessType: video.accessType,
        publishedAt: video.publishedAt,
        views: video.views || 0,
        downloadsCount,
        likesCount,
        commentsCount: comments.length,
        partsCount: parts.length,
        likedByMe: user ? db.likes.some((l) => l.videoId === video.id && l.userId === user.id) : false,
        favoritedByMe: user ? db.favorites.some((f) => f.videoId === video.id && f.userId === user.id) : false,
        multiPartEnabled: parts.length > 0,
      },
      parts,
      comments,
      rewardCallbackConfigured: Boolean(process.env.REWARD_WEBHOOK_SECRET),
    });
  });

  // ---------- REQUEST / INITIALIZE PART UNLOCK ----------
  router.post(
    '/multipart/videos/:videoId/parts/:partId/request-access',
    requireUser,
    async (req: AuthedReq, res) => {
      const user = req.authUser!;
      const videoId = String(req.params.videoId);
      const partId = String(req.params.partId);

      const outcome = await withDbTransaction((db) => {
        const part = db.video_parts.find(
          (p) => p.id === partId && p.videoId === videoId && p.enabled && p.published
        );
        if (!part) return {error: 'Video part not found or disabled.', status: 404 as const};

        if (part.accessMethod === 'FREE') {
          return {part: sanitizePartForClient(part, db, user)};
        }

        if (part.accessMethod === 'PREMIUM') {
          if (hasActivePremium(user)) {
            return {part: sanitizePartForClient(part, db, user)};
          }
          return {
            error: 'Active Premium membership is required to unlock this part.',
            status: 403 as const,
          };
        }

        let rec = db.part_unlocks.find((r) => r.partId === part.id && r.userId === user.id);
        const now = new Date().toISOString();

        // If previously expired, reset cleanly to allow a fresh verified request
        if (rec && rec.status === 'UNLOCKED' && rec.expiresAt && new Date(rec.expiresAt).getTime() <= Date.now()) {
          rec.status = part.accessMethod === 'ADMIN_APPROVED' ? 'PENDING_APPROVAL' : 'IN_PROGRESS';
          rec.completedSteps = [];
          rec.unlockedAt = null;
          rec.expiresAt = null;
          rec.nonceToken = crypto.randomBytes(16).toString('hex');
          rec.updatedAt = now;
        }

        if (!rec) {
          rec = {
            id: createId('unl'),
            videoId,
            partId,
            userId: user.id,
            userName: user.name,
            userCode: user.userCode,
            accessMethod: part.accessMethod,
            status: part.accessMethod === 'ADMIN_APPROVED' ? 'PENDING_APPROVAL' : 'IN_PROGRESS',
            completedSteps: [],
            requiredSteps: part.accessMethod === 'ADMIN_APPROVED' ? 1 : part.requiredSteps,
            nonceToken: crypto.randomBytes(16).toString('hex'),
            grantedBy: null,
            unlockNote: sanitizeText(req.body?.note || '', 300),
            unlockedAt: null,
            expiresAt: null,
            revokedAt: null,
            revokedBy: null,
            createdAt: now,
            updatedAt: now,
          };
          db.part_unlocks.unshift(rec);
        } else if (rec.status === 'LOCKED') {
          rec.status = part.accessMethod === 'ADMIN_APPROVED' ? 'PENDING_APPROVAL' : 'IN_PROGRESS';
          rec.updatedAt = now;
        }

        return {
          part: sanitizePartForClient(part, db, user),
          message:
            part.accessMethod === 'ADMIN_APPROVED'
              ? 'Access request submitted for administrator review.'
              : 'Unlock session initialized. Complete each step via verified server-side confirmation.',
        };
      });

      if ('error' in outcome) {
        res.status(outcome.status ?? 400).json({error: outcome.error});
        return;
      }
      res.json(outcome);
    }
  );

  // ---------- CHECK REAL-TIME PART ACCESS ----------
  router.get('/multipart/videos/:videoId/parts/:partId/access', optionalAuth, (req: AuthedReq, res) => {
    const db = loadDb();
    const user = req.authUser;
    const part = db.video_parts.find(
      (p) => p.id === String(req.params.partId) && p.videoId === String(req.params.videoId)
    );
    if (!part) {
      res.status(404).json({error: 'Part not found.'});
      return;
    }
    res.json({part: sanitizePartForClient(part, db, user)});
  });

  // ---------- PROTECTED STREAM URL RESOLUTION ----------
  router.post('/multipart/videos/:videoId/parts/:partId/play', optionalAuth, async (req: AuthedReq, res) => {
    const user = req.authUser;
    const videoId = String(req.params.videoId);
    const partId = String(req.params.partId);

    const outcome = await withDbTransaction((db) => {
      const part = db.video_parts.find((p) => p.id === partId && p.videoId === videoId);
      if (!part) return {error: 'Part not found.', status: 404 as const};
      const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
      if (!isAdmin && (!part.enabled || !part.published)) {
        return {error: 'This video part is currently unavailable.', status: 403 as const};
      }
      const access = evaluatePartAccess(part, user, db);
      if (!access.unlocked) {
        return {
          error: access.reason || 'Unlock this part before playback.',
          status: 403 as const,
        };
      }
      part.views = (part.views || 0) + 1;
      return {
        videoUrl: part.videoUrl,
        title: part.title,
        quality: part.quality,
        partNumber: part.partNumber,
        expiresAt: access.expiresAt,
        remainingSeconds: access.remainingSeconds,
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 403).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  // ---------- PROTECTED DOWNLOAD AUTHORIZATION ----------
  router.post('/multipart/videos/:videoId/parts/:partId/download', optionalAuth, async (req: AuthedReq, res) => {
    const user = req.authUser;
    const videoId = String(req.params.videoId);
    const partId = String(req.params.partId);

    const outcome = await withDbTransaction((db) => {
      const video = db.videos.find((v) => v.id === videoId);
      const part = db.video_parts.find((p) => p.id === partId && p.videoId === videoId);
      if (!video || !part) return {error: 'Video part not found.', status: 404 as const};
      const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
      if (!isAdmin && (!part.enabled || !part.published)) {
        return {error: 'This video part is disabled.', status: 403 as const};
      }
      const access = evaluatePartAccess(part, user, db);
      if (!access.unlocked) {
        return {
          error: access.reason || 'Unlock this part before downloading.',
          status: 403 as const,
        };
      }

      const rawTarget = part.downloadUrl || part.videoUrl;
      if (!rawTarget) {
        return {error: 'No downloadable file is configured for this part.', status: 404 as const};
      }

      part.downloadsCount = (part.downloadsCount || 0) + 1;
      video.downloadsCount = (video.downloadsCount || 0) + 1;
      db.downloads.unshift({
        id: createId('dl'),
        videoId: video.id,
        partId: part.id,
        userId: user?.id || 'guest',
        partTitle: part.title,
        quality: part.quality,
        completed: true,
        createdAt: new Date().toISOString(),
      });
      if (db.downloads.length > 50000) db.downloads = db.downloads.slice(0, 50000);

      // If it's a locally uploaded file under /api/uploads/videos/, return a short-lived signed attachment token
      const localMatch = /^\/api\/uploads\/videos\/(vidf_[a-f0-9]{16}\.(mp4|webm|ogg))$/.exec(rawTarget);
      if (localMatch) {
        const token = signDownloadToken({
          partId: part.id,
          userId: user?.id || 'guest',
          filename: localMatch[1],
          exp: Date.now() + 5 * 60 * 1000,
        });
        return {
          mode: 'stream' as const,
          downloadUrl: `/api/multipart/download-file/${encodeURIComponent(token)}`,
          filename: `${part.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) || `part_${part.partNumber}`}.${localMatch[2]}`,
          downloadsCount: part.downloadsCount,
          videoDownloadsCount: video.downloadsCount,
        };
      }

      return {
        mode: 'external' as const,
        downloadUrl: rawTarget,
        filename: `${part.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) || `part_${part.partNumber}`}.mp4`,
        downloadsCount: part.downloadsCount,
        videoDownloadsCount: video.downloadsCount,
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 403).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  // Short-lived signed file download endpoint
  router.get('/multipart/download-file/:token', (req, res) => {
    const token = String(req.params.token || '');
    const verified = verifyDownloadToken(token);
    if (!verified) {
      res.status(403).json({error: 'Download link expired or invalid.'});
      return;
    }
    if (!/^vidf_[a-f0-9]{16}\.(mp4|webm|ogg)$/.test(verified.filename)) {
      res.status(404).json({error: 'File not found.'});
      return;
    }
    const resolved = path.resolve(VIDEO_UPLOADS_DIR, verified.filename);
    if (!resolved.startsWith(VIDEO_UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({error: 'File not found.'});
      return;
    }
    const stat = fs.statSync(resolved);
    const ext = path.extname(resolved).slice(1);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', `video/${ext}`);
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Content-Disposition', `attachment; filename="pompom_part.${ext}"`);
    fs.createReadStream(resolved).pipe(res);
  });

  // ---------- APPROVED REWARD / SPONSOR SERVER-SIDE CALLBACK ----------
  // Requires HMAC-SHA256 signature computed with process.env.REWARD_WEBHOOK_SECRET.
  // Never unlocks based on ordinary Adsterra impressions, clicks, or client timers.
  router.post('/multipart/reward-callback', async (req, res) => {
    const secret = process.env.REWARD_WEBHOOK_SECRET;
    if (!secret) {
      res.status(503).json({
        error: 'Approved reward webhook secret is not configured on the server.',
      });
      return;
    }

    const sigHeader = String(req.headers['x-reward-signature'] || '');
    const nonceToken = sanitizeText(req.body?.nonceToken, 80);
    const callbackNonce = sanitizeText(req.body?.callbackNonce, 120);
    const stepNumber = Math.floor(Number(req.body?.stepNumber || 0));
    const provider = sanitizeText(req.body?.provider || 'approved_partner', 60);

    if (!sigHeader || !nonceToken || !callbackNonce || stepNumber < 1) {
      res.status(400).json({error: 'Missing required callback fields or signature.'});
      return;
    }

    const signedPayload = `${nonceToken}:${stepNumber}:${callbackNonce}:${provider}`;
    const expectedSig = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
    const a = Buffer.from(sigHeader, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({error: 'Invalid webhook signature.'});
      return;
    }

    const outcome = await withDbTransaction((db) => {
      if (db.reward_nonces.some((n) => n.nonce === callbackNonce)) {
        return {error: 'Duplicate callback nonce rejected.', status: 409 as const};
      }
      const rec = db.part_unlocks.find((r) => r.nonceToken === nonceToken);
      if (!rec) return {error: 'Unlock session not found.', status: 404 as const};
      if (rec.accessMethod !== 'APPROVED_REWARD') {
        return {error: 'This part does not use approved reward verification.', status: 400 as const};
      }
      if (rec.status === 'REVOKED') {
        return {error: 'Access record was revoked.', status: 403 as const};
      }
      const part = db.video_parts.find((p) => p.id === rec.partId);
      if (!part) return {error: 'Video part not found.', status: 404 as const};

      db.reward_nonces.unshift({
        nonce: callbackNonce,
        partUnlockId: rec.id,
        stepNumber,
        provider,
        usedAt: new Date().toISOString(),
      });
      if (db.reward_nonces.length > 50000) db.reward_nonces = db.reward_nonces.slice(0, 50000);

      if (!rec.completedSteps.includes(stepNumber)) {
        rec.completedSteps = [...rec.completedSteps, stepNumber].sort((x, y) => x - y);
      }
      rec.updatedAt = new Date().toISOString();

      if (rec.completedSteps.length >= rec.requiredSteps) {
        const now = new Date();
        rec.status = 'UNLOCKED';
        rec.unlockedAt = now.toISOString();
        rec.grantedBy = `CALLBACK:${provider}`;
        rec.expiresAt =
          part.accessDurationHours > 0
            ? new Date(now.getTime() + part.accessDurationHours * 3600000).toISOString()
            : null;
        part.unlocksCount = (part.unlocksCount || 0) + 1;
      } else {
        rec.status = 'IN_PROGRESS';
      }

      return {
        ok: true,
        status: rec.status,
        completedSteps: rec.completedSteps,
        requiredSteps: rec.requiredSteps,
        expiresAt: rec.expiresAt,
      };
    });

    if ('error' in outcome) {
      res.status(typeof outcome.status === 'number' ? outcome.status : 400).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  // ---------- ADMIN MULTI-PART MANAGEMENT & STATS ----------
  router.get('/admin/multipart/overview', requireAdmin, (_req, res) => {
    const db = loadDb();
    const totalViews = db.videos.reduce((s, v) => s + (v.views || 0), 0);
    const totalDownloads = Math.max(
      db.downloads.length,
      db.videos.reduce((s, v) => s + (v.downloadsCount || 0), 0)
    );
    const totalLikes = db.likes.length;
    const totalComments = db.comments.length;
    const totalUnlockAttempts = db.part_unlocks.length;
    const totalUnlockedParts = db.part_unlocks.filter((r) => isRecordActive(r) || r.status === 'UNLOCKED').length;
    const pendingApprovals = db.part_unlocks.filter((r) => r.status === 'PENDING_APPROVAL').length;
    const unlockSuccessRate =
      totalUnlockAttempts > 0 ? Math.round((totalUnlockedParts / totalUnlockAttempts) * 100) : 0;

    const mostDownloadedVideos = [...db.videos]
      .map((v) => ({
        id: v.id,
        title: v.title,
        views: v.views || 0,
        downloadsCount:
          v.downloadsCount ||
          db.video_parts
            .filter((p) => p.videoId === v.id)
            .reduce((s, p) => s + (p.downloadsCount || 0), 0),
        partsCount: db.video_parts.filter((p) => p.videoId === v.id).length,
      }))
      .sort((a, b) => b.downloadsCount - a.downloadsCount)
      .slice(0, 10);

    const mostPopularParts = [...db.video_parts]
      .map((p) => {
        const video = db.videos.find((v) => v.id === p.videoId);
        return {
          id: p.id,
          videoId: p.videoId,
          videoTitle: video?.title || 'Unknown',
          partNumber: p.partNumber,
          title: p.title,
          quality: p.quality,
          views: p.views || 0,
          downloadsCount: p.downloadsCount || 0,
          unlocksCount: p.unlocksCount || 0,
        };
      })
      .sort((a, b) => b.downloadsCount + b.views - (a.downloadsCount + a.views))
      .slice(0, 10);

    res.json({
      stats: {
        totalViews,
        totalDownloads,
        totalLikes,
        totalComments,
        totalParts: db.video_parts.length,
        totalUnlockedParts,
        pendingApprovals,
        unlockSuccessRate,
      },
      mostDownloadedVideos,
      mostPopularParts,
      rewardCallbackConfigured: Boolean(process.env.REWARD_WEBHOOK_SECRET),
    });
  });

  router.get('/admin/multipart/videos', requireAdmin, (_req, res) => {
    const db = loadDb();
    const list = db.videos.map((v) => {
      const parts = db.video_parts.filter((p) => p.videoId === v.id);
      return {
        id: v.id,
        title: v.title,
        thumbnailUrl: v.thumbnailUrl,
        category: v.category,
        status: v.status,
        views: v.views || 0,
        downloadsCount: Math.max(v.downloadsCount || 0, parts.reduce((s, p) => s + (p.downloadsCount || 0), 0)),
        partsCount: parts.length,
        unlocksCount: parts.reduce((s, p) => s + (p.unlocksCount || 0), 0),
        publishedAt: v.publishedAt,
      };
    });
    res.json({videos: list});
  });

  router.get('/admin/multipart/videos/:videoId/parts', requireAdmin, (req, res) => {
    const db = loadDb();
    const videoId = String(req.params.videoId);
    const parts = db.video_parts
      .filter((p) => p.videoId === videoId)
      .sort((a, b) => a.partNumber - b.partNumber);
    res.json({parts});
  });

  router.post('/admin/multipart/videos/:videoId/parts', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const videoId = String(req.params.videoId);
    const title = sanitizeText(req.body?.title, 120);
    const thumbnailUrl = sanitizeUrl(req.body?.thumbnailUrl);
    const videoUrl = sanitizeUrl(req.body?.videoUrl);
    const downloadUrl = sanitizeUrl(req.body?.downloadUrl);
    const quality: 'HD' | 'SD' = req.body?.quality === 'SD' ? 'SD' : 'HD';
    const duration = sanitizeText(req.body?.duration || '00:00', 20);
    const enabled = Boolean(req.body?.enabled ?? true);
    const published = Boolean(req.body?.published ?? true);
    const rawMethod = String(req.body?.accessMethod || 'FREE');
    const accessMethod: PartAccessMethod = [
      'FREE',
      'PREMIUM',
      'ADMIN_APPROVED',
      'APPROVED_REWARD',
    ].includes(rawMethod)
      ? (rawMethod as PartAccessMethod)
      : 'FREE';
    const accessDurationHours = Math.max(0, Math.min(8760, Math.floor(Number(req.body?.accessDurationHours ?? 24))));
    const requiredSteps = Math.max(1, Math.min(8, Math.floor(Number(req.body?.requiredSteps || 4))));
    const rewardProviderNote = sanitizeText(req.body?.rewardProviderNote || '', 300);

    if (!title || !videoUrl) {
      res.status(400).json({error: 'Part title and authorized video URL are required.'});
      return;
    }

    const outcome = await withDbTransaction((db) => {
      const video = db.videos.find((v) => v.id === videoId);
      if (!video) return {error: 'Parent video not found.', status: 404 as const};
      const existing = db.video_parts.filter((p) => p.videoId === videoId);
      if (existing.length >= 20) {
        return {error: 'Maximum of 20 parts per video reached.', status: 400 as const};
      }
      const nextNum = existing.reduce((m, p) => Math.max(m, p.partNumber), 0) + 1;
      const now = new Date().toISOString();
      const part: VideoPartDoc = {
        id: createId('prt'),
        videoId,
        partNumber: nextNum,
        title,
        thumbnailUrl: thumbnailUrl || video.thumbnailUrl,
        videoUrl,
        downloadUrl: downloadUrl || videoUrl,
        quality,
        duration,
        enabled,
        published,
        accessMethod,
        accessDurationHours,
        requiredSteps: accessMethod === 'ADMIN_APPROVED' ? 1 : requiredSteps,
        stepsConfig: buildDefaultSteps(
          accessMethod === 'ADMIN_APPROVED' ? 1 : requiredSteps,
          accessMethod
        ),
        rewardProviderNote,
        views: 0,
        downloadsCount: 0,
        unlocksCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      db.video_parts.push(part);
      video.multiPartEnabled = true;
      pushAdminLog(
        db,
        actor,
        'VIDEO_PART_CREATED',
        'VIDEO_PART',
        part.id,
        `Added Part ${part.partNumber} "${part.title}" (${accessMethod}, ${quality}) to "${video.title}".`
      );
      return {part};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.status(201).json(outcome);
  });

  router.patch('/admin/multipart/parts/:partId', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const partId = String(req.params.partId);
    const outcome = await withDbTransaction((db) => {
      const part = db.video_parts.find((p) => p.id === partId);
      if (!part) return {error: 'Part not found.', status: 404 as const};
      if (req.body?.title !== undefined) part.title = sanitizeText(req.body.title, 120);
      if (req.body?.thumbnailUrl !== undefined) part.thumbnailUrl = sanitizeUrl(req.body.thumbnailUrl);
      if (req.body?.videoUrl !== undefined) {
        const clean = sanitizeUrl(req.body.videoUrl);
        if (clean) part.videoUrl = clean;
      }
      if (req.body?.downloadUrl !== undefined) part.downloadUrl = sanitizeUrl(req.body.downloadUrl);
      if (req.body?.quality === 'HD' || req.body?.quality === 'SD') part.quality = req.body.quality;
      if (req.body?.duration !== undefined) part.duration = sanitizeText(req.body.duration, 20);
      if (typeof req.body?.enabled === 'boolean') part.enabled = req.body.enabled;
      if (typeof req.body?.published === 'boolean') part.published = req.body.published;
      if (req.body?.partNumber !== undefined) {
        part.partNumber = Math.max(1, Math.min(20, Math.floor(Number(req.body.partNumber))));
      }
      if (req.body?.accessDurationHours !== undefined) {
        part.accessDurationHours = Math.max(0, Math.min(8760, Math.floor(Number(req.body.accessDurationHours))));
      }
      if (req.body?.accessMethod && ['FREE', 'PREMIUM', 'ADMIN_APPROVED', 'APPROVED_REWARD'].includes(String(req.body.accessMethod))) {
        part.accessMethod = req.body.accessMethod as PartAccessMethod;
      }
      if (req.body?.requiredSteps !== undefined) {
        const n = Math.max(1, Math.min(8, Math.floor(Number(req.body.requiredSteps))));
        part.requiredSteps = part.accessMethod === 'ADMIN_APPROVED' ? 1 : n;
        part.stepsConfig = buildDefaultSteps(part.requiredSteps, part.accessMethod);
      }
      if (req.body?.rewardProviderNote !== undefined) {
        part.rewardProviderNote = sanitizeText(req.body.rewardProviderNote, 300);
      }
      part.updatedAt = new Date().toISOString();
      pushAdminLog(db, actor, 'VIDEO_PART_UPDATED', 'VIDEO_PART', part.id, `Updated "${part.title}".`);
      return {part};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 404).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  router.delete('/admin/multipart/parts/:partId', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const partId = String(req.params.partId);
    await withDbTransaction((db) => {
      const part = db.video_parts.find((p) => p.id === partId);
      if (!part) return;
      db.video_parts = db.video_parts.filter((p) => p.id !== partId);
      db.part_unlocks = db.part_unlocks.filter((r) => r.partId !== partId);
      const video = db.videos.find((v) => v.id === part.videoId);
      if (video) {
        video.multiPartEnabled = db.video_parts.some((p) => p.videoId === video.id);
      }
      pushAdminLog(db, actor, 'VIDEO_PART_DELETED', 'VIDEO_PART', partId, `Deleted part "${part.title}".`);
    });
    res.json({ok: true});
  });

  router.post('/admin/multipart/videos/:videoId/reorder', requireAdmin, async (req: AuthedReq, res) => {
    const videoId = String(req.params.videoId);
    const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds.map(String) : [];
    await withDbTransaction((db) => {
      orderedIds.forEach((id: string, idx: number) => {
        const part = db.video_parts.find((p) => p.id === id && p.videoId === videoId);
        if (part) part.partNumber = idx + 1;
      });
    });
    res.json({ok: true});
  });

  // User Access Records Management
  router.get('/admin/multipart/access-records', requireAdmin, (req, res) => {
    const db = loadDb();
    const statusFilter = sanitizeText(req.query.status || 'ALL', 30);
    const records = db.part_unlocks
      .filter((r) => statusFilter === 'ALL' || r.status === statusFilter)
      .slice(0, 200)
      .map((r) => {
        const video = db.videos.find((v) => v.id === r.videoId);
        const part = db.video_parts.find((p) => p.id === r.partId);
        return {
          ...r,
          videoTitle: video?.title || 'Deleted video',
          partTitle: part?.title || 'Deleted part',
          partNumber: part?.partNumber || 0,
          quality: part?.quality || 'HD',
          remainingSeconds: computeRemainingSeconds(r.expiresAt),
        };
      });
    res.json({records});
  });

  router.post('/admin/multipart/access-records/:id/grant', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const customHours = req.body?.durationHours !== undefined ? Number(req.body.durationHours) : undefined;
    const outcome = await withDbTransaction((db) => {
      const rec = db.part_unlocks.find((r) => r.id === id);
      if (!rec) return {error: 'Access record not found.', status: 404 as const};
      const part = db.video_parts.find((p) => p.id === rec.partId);
      const hours = customHours !== undefined ? Math.max(0, customHours) : part?.accessDurationHours ?? 24;
      const now = new Date();
      rec.status = 'UNLOCKED';
      rec.completedSteps = Array.from({length: rec.requiredSteps || 1}, (_, i) => i + 1);
      rec.unlockedAt = now.toISOString();
      rec.revokedAt = null;
      rec.revokedBy = null;
      rec.grantedBy = `ADMIN:${actor.id}`;
      rec.expiresAt = hours > 0 ? new Date(now.getTime() + hours * 3600000).toISOString() : null;
      rec.updatedAt = now.toISOString();
      if (part) part.unlocksCount = (part.unlocksCount || 0) + 1;

      pushAdminLog(
        db,
        actor,
        'PART_ACCESS_GRANTED',
        'PART_UNLOCK',
        rec.id,
        `Granted access for ${rec.userName} to "${part?.title || rec.partId}" (${hours === 0 ? 'unlimited' : `${hours}h`}).`
      );
      pushNotification(db, {
        userId: rec.userId,
        type: 'VIDEO',
        title: 'Video Part Unlocked',
        message: `Access approved for ${part?.title || 'your requested video part'}.`,
        linkTab: 'home',
      });
      return {record: rec};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 404).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  router.post('/admin/multipart/access-records/:id/approve-step', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const stepNumber = Math.floor(Number(req.body?.stepNumber || 1));
    const outcome = await withDbTransaction((db) => {
      const rec = db.part_unlocks.find((r) => r.id === id);
      if (!rec) return {error: 'Access record not found.', status: 404 as const};
      const part = db.video_parts.find((p) => p.id === rec.partId);
      if (!rec.completedSteps.includes(stepNumber)) {
        rec.completedSteps = [...rec.completedSteps, stepNumber].sort((a, b) => a - b);
      }
      rec.updatedAt = new Date().toISOString();
      if (rec.completedSteps.length >= rec.requiredSteps) {
        const now = new Date();
        const hours = part?.accessDurationHours ?? 24;
        rec.status = 'UNLOCKED';
        rec.unlockedAt = now.toISOString();
        rec.grantedBy = `ADMIN:${actor.id}`;
        rec.expiresAt = hours > 0 ? new Date(now.getTime() + hours * 3600000).toISOString() : null;
        if (part) part.unlocksCount = (part.unlocksCount || 0) + 1;
      }
      pushAdminLog(db, actor, 'PART_STEP_APPROVED', 'PART_UNLOCK', rec.id, `Approved step ${stepNumber}.`);
      return {record: rec};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 404).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  router.post('/admin/multipart/access-records/:id/revoke', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const outcome = await withDbTransaction((db) => {
      const rec = db.part_unlocks.find((r) => r.id === id);
      if (!rec) return {error: 'Access record not found.', status: 404 as const};
      const now = new Date().toISOString();
      rec.status = 'REVOKED';
      rec.revokedAt = now;
      rec.revokedBy = actor.id;
      rec.expiresAt = now;
      rec.updatedAt = now;
      pushAdminLog(db, actor, 'PART_ACCESS_REVOKED', 'PART_UNLOCK', rec.id, `Revoked access for ${rec.userName}.`);
      return {record: rec};
    });
    if ('error' in outcome) {
      res.status(outcome.status ?? 404).json({error: outcome.error});
      return;
    }
    res.json(outcome);
  });

  router.post('/admin/multipart/direct-grant', requireAdmin, async (req: AuthedReq, res) => {
    const actor = req.authUser!;
    const userIdentifier = sanitizeText(req.body?.userIdentifier, 120).toLowerCase();
    const partId = sanitizeText(req.body?.partId, 80);
    const hours = Math.max(0, Math.min(8760, Math.floor(Number(req.body?.durationHours ?? 24))));

    const outcome = await withDbTransaction((db) => {
      const targetUser = db.users.find(
        (u) =>
          u.id === userIdentifier ||
          u.userCode.toLowerCase() === userIdentifier ||
          u.email.toLowerCase() === userIdentifier ||
          u.username.toLowerCase() === userIdentifier
      );
      if (!targetUser) return {error: 'User not found by ID, code, username, or email.', status: 404 as const};
      const part = db.video_parts.find((p) => p.id === partId);
      if (!part) return {error: 'Video part not found.', status: 404 as const};

      const now = new Date();
      let rec = db.part_unlocks.find((r) => r.userId === targetUser.id && r.partId === part.id);
      if (!rec) {
        rec = {
          id: createId('unl'),
          videoId: part.videoId,
          partId: part.id,
          userId: targetUser.id,
          userName: targetUser.name,
          userCode: targetUser.userCode,
          accessMethod: part.accessMethod,
          status: 'UNLOCKED',
          completedSteps: Array.from({length: part.requiredSteps || 1}, (_, i) => i + 1),
          requiredSteps: part.requiredSteps || 1,
          nonceToken: crypto.randomBytes(16).toString('hex'),
          grantedBy: `ADMIN:${actor.id}`,
          unlockNote: 'Direct admin grant',
          unlockedAt: now.toISOString(),
          expiresAt: hours > 0 ? new Date(now.getTime() + hours * 3600000).toISOString() : null,
          revokedAt: null,
          revokedBy: null,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        db.part_unlocks.unshift(rec);
      } else {
        rec.status = 'UNLOCKED';
        rec.completedSteps = Array.from({length: rec.requiredSteps || 1}, (_, i) => i + 1);
        rec.revokedAt = null;
        rec.revokedBy = null;
        rec.grantedBy = `ADMIN:${actor.id}`;
        rec.unlockedAt = now.toISOString();
        rec.expiresAt = hours > 0 ? new Date(now.getTime() + hours * 3600000).toISOString() : null;
        rec.updatedAt = now.toISOString();
      }
      part.unlocksCount = (part.unlocksCount || 0) + 1;
      pushAdminLog(db, actor, 'PART_DIRECT_GRANT', 'PART_UNLOCK', rec.id, `Directly granted "${part.title}" to ${targetUser.name}.`);
      return {record: rec};
    });

    if ('error' in outcome) {
      res.status(outcome.status ?? 400).json({error: outcome.error});
      return;
    }
    res.status(201).json(outcome);
  });

  return router;
}
