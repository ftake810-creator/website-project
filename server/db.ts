import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {PRIMARY_ADMIN_PHONE} from './security.ts';
import type {
  AdminLogDoc,
  AppSettingsDoc,
  DatabaseSchema,
  NotificationDoc,
  NotificationType,
  TransactionDoc,
  TxDirection,
  TxType,
  UserDoc,
  WalletDoc,
} from './types.ts';

export const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR || './data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
export const VIDEO_UPLOADS_DIR = path.resolve(UPLOADS_DIR, 'videos');
const DB_FILE = path.resolve(DATA_DIR, 'pompom-db.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, {recursive: true});
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, {recursive: true});
  if (!fs.existsSync(VIDEO_UPLOADS_DIR)) fs.mkdirSync(VIDEO_UPLOADS_DIR, {recursive: true});
}

export function createDefaultSettings(): AppSettingsDoc {
  return {
    appName: 'POM POM GROUP',
    tagline: 'Premium 18+ Video Streaming Platform',
    currencySymbol: '৳',
    currencyCode: 'BDT',
    referralBonusAmount: 50,
    minDeposit: 100,
    minWithdrawal: 200,
    depositMethods: [
      {
        name: 'bKash',
        accountNumber: '01727936180',
        type: 'Personal',
        instructions: 'Send money using bKash app and submit the exact Transaction ID with screenshot proof.',
      },
      {
        name: 'Nagad',
        accountNumber: '01727936180',
        type: 'Personal',
        instructions: 'Send money using Nagad app and submit the Transaction ID for admin review.',
      },
      {
        name: 'Rocket',
        accountNumber: '01727936180',
        type: 'Personal',
        instructions: 'Complete transfer via Rocket and upload payment receipt proof.',
      },
    ],
    supportContact: '01727936180',
    supportEmail: 'support@pompomgroup.example',
    aboutText:
      'POM POM GROUP is an adult (18+) streaming and community platform designed for mobile-first viewing, verified content governance, and transparent moderation.',
    privacyPolicyText:
      'We collect only account details, guest session tokens, watch history, likes, comments, and reports necessary to operate the platform. Third-party ad placements run inside isolated sandboxed frames and do not receive your private account credentials.',
    termsOfServiceText:
      'Access is strictly restricted to adults meeting legal age requirements in their jurisdiction. Only verified, consenting, authorized, and legally compliant content is permitted. Non-consensual, exploitative, or underage material is strictly prohibited and removed immediately.',
    dmcaContactEmail: 'legal@pompomgroup.example',
    announcementsBanner: '',
    ageGateEnabled: true,
    registrationOpen: true,
    maintenanceMode: false,
    defaultVideoAccess: 'FREE',
    optionalPreRollAds: false,
    guestBrowsingEnabled: true,
    primaryAdminPhone: PRIMARY_ADMIN_PHONE,
    updatedAt: new Date().toISOString(),
  };
}

function createEmptyDb(): DatabaseSchema {
  return {
    users: [],
    admins: [],
    categories: [],
    tasks: [],
    task_submissions: [],
    videos: [],
    video_parts: [],
    part_unlocks: [],
    downloads: [],
    reward_nonces: [],
    likes: [],
    views: [],
    favorites: [],
    posts: [],
    comments: [],
    advertisements: [],
    homepage_banners: [],
    referrals: [],
    wallets: [],
    transactions: [],
    deposits: [],
    withdrawals: [],
    notifications: [],
    reports: [],
    app_settings: createDefaultSettings(),
    admin_logs: [],
    sessions: [],
    otp_codes: [],
    password_resets: [],
  };
}

let cachedDb: DatabaseSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export function loadDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const fresh = createEmptyDb();
    persistDbSync(fresh);
    cachedDb = fresh;
    return fresh;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const defaults = createEmptyDb();
    const users = (parsed.users || []).map((u) => ({
      ...u,
      isGuest: Boolean(u.isGuest),
      membershipTier: u.membershipTier || 'FREE',
      membershipExpiresAt: u.membershipExpiresAt || null,
      watchHistory: Array.isArray(u.watchHistory) ? u.watchHistory : [],
    }));
    const videos = (parsed.videos || []).map((v) => ({
      ...v,
      sourceType: v.sourceType || 'URL',
      categoryId: v.categoryId || null,
      tags: Array.isArray(v.tags) ? v.tags : [],
      isHD: v.isHD ?? true,
      isPremium: Boolean(v.isPremium),
      isFeatured: Boolean(v.isFeatured),
      accessType: v.accessType || (v.isPremium ? 'PREMIUM' : 'FREE'),
      optionalPreRollAdEnabled: Boolean(v.optionalPreRollAdEnabled),
      consentConfirmed: v.consentConfirmed ?? true,
      downloadsCount: Number(v.downloadsCount || 0),
      likesCount: Number(v.likesCount || 0),
      commentsCount: Number(v.commentsCount || 0),
      multiPartEnabled: Boolean(v.multiPartEnabled),
    }));
    const comments = (parsed.comments || []).map((c) => ({
      ...c,
      videoId: c.videoId || null,
      parentId: c.parentId || null,
      authorAvatar: c.authorAvatar || '',
      likes: Array.isArray(c.likes) ? c.likes : [],
    }));
    const reports = (parsed.reports || []).map((r) => ({
      ...r,
      reporterEmail: r.reporterEmail || '',
      reportKind: r.reportKind || 'INAPPROPRIATE',
      ownershipStatement: r.ownershipStatement || '',
      adminNote: r.adminNote || '',
    }));

    cachedDb = {
      ...defaults,
      ...parsed,
      users,
      videos,
      comments,
      reports,
      video_parts: Array.isArray(parsed.video_parts) ? parsed.video_parts : [],
      part_unlocks: Array.isArray(parsed.part_unlocks) ? parsed.part_unlocks : [],
      downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
      reward_nonces: Array.isArray(parsed.reward_nonces) ? parsed.reward_nonces : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      likes: Array.isArray(parsed.likes) ? parsed.likes : [],
      views: Array.isArray(parsed.views) ? parsed.views : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      advertisements: Array.isArray(parsed.advertisements) ? parsed.advertisements : [],
      homepage_banners: Array.isArray(parsed.homepage_banners) ? parsed.homepage_banners : [],
      app_settings: {
        ...defaults.app_settings,
        ...(parsed.app_settings || {}),
        primaryAdminPhone: PRIMARY_ADMIN_PHONE,
      },
    };
    return cachedDb;
  } catch (err) {
    console.error('Failed to read database file, starting backup recovery:', err);
    const fresh = createEmptyDb();
    cachedDb = fresh;
    return fresh;
  }
}

function persistDbSync(db: DatabaseSchema): void {
  ensureDirs();
  const tmpFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function withDbTransaction<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  const result = writeQueue.then(async () => {
    const db = loadDb();
    const out = await fn(db);
    persistDbSync(db);
    return out;
  });
  writeQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

export function createId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || createId('cat');
}

export function generateUserCode(db: DatabaseSchema): string {
  const seq = 100001 + db.users.length;
  const suffix = crypto.randomInt(10, 99);
  const candidate = `PPG-${seq}${suffix}`;
  if (db.users.some((u) => u.userCode === candidate)) {
    return `PPG-${crypto.randomInt(20000000, 99999999)}`;
  }
  return candidate;
}

export function generateReferralCode(db: DatabaseSchema): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 10; attempt++) {
    let code = 'PPG';
    for (let i = 0; i < 6; i++) {
      code += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    if (!db.users.some((u) => u.referralCode === code)) return code;
  }
  return `PPG${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function getOrCreateWallet(db: DatabaseSchema, userId: string): WalletDoc {
  let wallet = db.wallets.find((w) => w.userId === userId);
  if (!wallet) {
    wallet = {
      userId,
      balance: 0,
      totalDeposited: 0,
      totalWithdrawn: 0,
      totalEarnedTasks: 0,
      totalEarnedReferrals: 0,
      updatedAt: new Date().toISOString(),
    };
    db.wallets.push(wallet);
  }
  return wallet;
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function applyLedgerTransaction(
  db: DatabaseSchema,
  params: {
    userId: string;
    type: TxType;
    direction: TxDirection;
    amount: number;
    description: string;
    referenceId: string;
    performedBy: string;
  }
): TransactionDoc {
  const amount = roundMoney(Number(params.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Transaction amount must be a positive number.');
  }

  const wallet = getOrCreateWallet(db, params.userId);
  const balanceBefore = roundMoney(wallet.balance);
  let balanceAfter: number;

  if (params.direction === 'CREDIT') {
    balanceAfter = roundMoney(balanceBefore + amount);
    if (params.type === 'DEPOSIT') wallet.totalDeposited = roundMoney(wallet.totalDeposited + amount);
    if (params.type === 'TASK_REWARD') wallet.totalEarnedTasks = roundMoney(wallet.totalEarnedTasks + amount);
    if (params.type === 'REFERRAL_BONUS') wallet.totalEarnedReferrals = roundMoney(wallet.totalEarnedReferrals + amount);
  } else {
    if (balanceBefore < amount) {
      throw new Error('Insufficient wallet balance.');
    }
    balanceAfter = roundMoney(balanceBefore - amount);
    if (params.type === 'WITHDRAWAL') wallet.totalWithdrawn = roundMoney(wallet.totalWithdrawn + amount);
  }

  wallet.balance = balanceAfter;
  wallet.updatedAt = new Date().toISOString();

  const tx: TransactionDoc = {
    id: createId('tx'),
    txRef: `TX-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    userId: params.userId,
    type: params.type,
    direction: params.direction,
    amount,
    balanceBefore,
    balanceAfter,
    description: params.description.slice(0, 300),
    referenceId: params.referenceId,
    performedBy: params.performedBy,
    createdAt: new Date().toISOString(),
  };

  db.transactions.unshift(tx);
  return tx;
}

export function pushNotification(
  db: DatabaseSchema,
  params: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    linkTab?: string;
  }
): NotificationDoc {
  const notif: NotificationDoc = {
    id: createId('ntf'),
    userId: params.userId,
    type: params.type,
    title: params.title.slice(0, 140),
    message: params.message.slice(0, 500),
    readBy: [],
    linkTab: params.linkTab || 'home',
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notif);
  if (db.notifications.length > 500) {
    db.notifications = db.notifications.slice(0, 500);
  }
  return notif;
}

export function pushAdminLog(
  db: DatabaseSchema,
  actor: Pick<UserDoc, 'id' | 'name' | 'role'>,
  action: string,
  targetType: string,
  targetId: string,
  details: string
): AdminLogDoc {
  const entry: AdminLogDoc = {
    id: createId('log'),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: action.slice(0, 120),
    targetType: targetType.slice(0, 60),
    targetId: targetId.slice(0, 120),
    details: details.slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  db.admin_logs.unshift(entry);
  if (db.admin_logs.length > 1000) {
    db.admin_logs = db.admin_logs.slice(0, 1000);
  }
  return entry;
}
