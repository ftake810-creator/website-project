export type UserRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED';
export type VerificationStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED';
export type MembershipTier = 'FREE' | 'MEMBER' | 'PREMIUM';
export type VideoAccessType = 'FREE' | 'PREMIUM' | 'MEMBERSHIP';
export type PartAccessMethod = 'FREE' | 'PREMIUM' | 'ADMIN_APPROVED' | 'APPROVED_REWARD';
export type UnlockStatus = 'LOCKED' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'UNLOCKED' | 'REVOKED' | 'EXPIRED';
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type TxType =
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'TASK_REWARD'
  | 'REFERRAL_BONUS'
  | 'ADMIN_CREDIT'
  | 'ADMIN_DEBIT';
export type TxDirection = 'CREDIT' | 'DEBIT';
export type NotificationType =
  | 'VIDEO'
  | 'POST'
  | 'TASK'
  | 'REFERRAL'
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'ANNOUNCEMENT'
  | 'SYSTEM';
export type ReportStatus = 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'REMOVED' | 'DISMISSED';
export type AdType = 'BANNER' | 'NATIVE' | 'SOCIAL_BAR' | 'POPUNDER' | 'SMARTLINK';
export type AdPlacement =
  | 'HOME_TOP'
  | 'BETWEEN_SECTIONS'
  | 'VIDEO_DETAIL'
  | 'SIDEBAR'
  | 'FOOTER';

export interface LoginEvent {
  at: string;
  ipHash: string;
  userAgent: string;
}

export interface WatchHistoryItem {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  duration: string;
  watchedAt: string;
}

export interface UserDoc {
  id: string;
  userCode: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  passwordHash: string;
  passwordSalt: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  verificationStatus: VerificationStatus;
  role: UserRole;
  status: AccountStatus;
  isGuest: boolean;
  membershipTier: MembershipTier;
  membershipExpiresAt: string | null;
  avatarUrl: string;
  contactInfo: string;
  bio: string;
  referralCode: string;
  referredBy: string | null;
  ageVerified18Plus: boolean;
  isPrimaryAdmin: boolean;
  loginHistory: LoginEvent[];
  watchHistory: WatchHistoryItem[];
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface AdminDoc {
  id: string;
  userId: string;
  phone: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN';
  badgeTitle: string;
  badgeSubtitle: string;
  assignedBy: string;
  createdAt: string;
}

export interface CategoryDoc {
  id: string;
  name: string;
  slug: string;
  description: string;
  thumbnailUrl: string;
  order: number;
  createdAt: string;
}

export interface TaskDoc {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  linkUrl: string;
  category: string;
  rewardAmount: number;
  deadline: string;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED';
  maxCompletions: number;
  completedCount: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSubmissionDoc {
  id: string;
  taskId: string;
  taskTitle: string;
  rewardAmount: number;
  userId: string;
  userName: string;
  userCode: string;
  proofText: string;
  proofImageUrl: string;
  status: RequestStatus;
  reviewedBy: string | null;
  reviewNote: string;
  createdAt: string;
  reviewedAt: string | null;
}

export interface UnlockStepConfig {
  stepNumber: number;
  title: string;
  description: string;
  providerName: string; // e.g. "Approved Sponsor Verification"
  verificationType: 'ADMIN_APPROVAL' | 'SIGNED_CALLBACK';
  callbackUrlHint: string;
}

export interface VideoPartDoc {
  id: string;
  videoId: string;
  partNumber: number; // 1..20
  title: string;
  thumbnailUrl: string;
  videoUrl: string;
  downloadUrl: string;
  quality: 'HD' | 'SD';
  duration: string;
  enabled: boolean;
  published: boolean;
  accessMethod: PartAccessMethod;
  accessDurationHours: number; // 0 = permanent while active
  requiredSteps: number; // e.g. 4 steps -> 0/4 .. 4/4
  stepsConfig: UnlockStepConfig[];
  rewardProviderNote: string;
  views: number;
  downloadsCount: number;
  unlocksCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PartUnlockDoc {
  id: string;
  videoId: string;
  partId: string;
  userId: string;
  userName: string;
  userCode: string;
  accessMethod: PartAccessMethod;
  status: UnlockStatus;
  completedSteps: number[]; // e.g. [1, 2]
  requiredSteps: number;
  nonceToken: string; // server-issued per-record correlation token for callbacks
  grantedBy: string | null; // 'CALLBACK:<provider>' | 'ADMIN:<id>' | 'PREMIUM' | 'FREE'
  unlockNote: string;
  unlockedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DownloadDoc {
  id: string;
  videoId: string;
  partId: string;
  userId: string;
  partTitle: string;
  quality: 'HD' | 'SD';
  completed: boolean;
  createdAt: string;
}

export interface RewardNonceDoc {
  nonce: string;
  partUnlockId: string;
  stepNumber: number;
  provider: string;
  usedAt: string;
}

export interface VideoDoc {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  videoUrl: string;
  sourceType: 'URL' | 'UPLOAD';
  category: string;
  categoryId: string | null;
  tags: string[];
  duration: string;
  isHD: boolean;
  isPremium: boolean;
  isFeatured: boolean;
  accessType: VideoAccessType;
  optionalPreRollAdEnabled: boolean;
  consentConfirmed: boolean;
  status: 'PUBLISHED' | 'DRAFT';
  views: number;
  downloadsCount: number;
  likesCount: number;
  commentsCount: number;
  multiPartEnabled: boolean;
  publishedAt: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LikeDoc {
  id: string;
  videoId: string;
  userId: string;
  createdAt: string;
}

export interface ViewDoc {
  id: string;
  videoId: string;
  userId: string;
  sessionHash: string;
  watchSeconds: number;
  dayKey: string; // YYYY-MM-DD
  createdAt: string;
}

export interface FavoriteDoc {
  id: string;
  videoId: string;
  userId: string;
  createdAt: string;
}

export interface PostDoc {
  id: string;
  title: string;
  content: string;
  imageUrl: string;
  type: 'POST' | 'ANNOUNCEMENT';
  status: 'PUBLISHED' | 'ARCHIVED';
  likes: string[];
  commentsCount: number;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface CommentDoc {
  id: string;
  postId: string;
  videoId: string | null;
  parentId: string | null;
  userId: string;
  authorName: string;
  authorCode: string;
  authorAvatar: string;
  authorRole: UserRole;
  content: string;
  likes: string[];
  createdAt: string;
}

export interface AdvertisementDoc {
  id: string;
  name: string;
  type: AdType;
  placement: AdPlacement;
  code: string;
  smartlinkUrl: string;
  enabled: boolean;
  showDesktop: boolean;
  showMobile: boolean;
  order: number;
  updatedAt: string;
}

export interface HomepageBannerDoc {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  placement: 'PROMO' | 'SLIDER';
  enabled: boolean;
  order: number;
  createdAt: string;
}

export interface ReferralDoc {
  id: string;
  referrerId: string;
  referrerCode: string;
  referredUserId: string;
  referredUserName: string;
  referredUserCode: string;
  bonusAmount: number;
  status: 'CREDITED' | 'PENDING' | 'FLAGGED';
  ipHash: string;
  createdAt: string;
}

export interface WalletDoc {
  userId: string;
  balance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  totalEarnedTasks: number;
  totalEarnedReferrals: number;
  updatedAt: string;
}

export interface TransactionDoc {
  id: string;
  txRef: string;
  userId: string;
  type: TxType;
  direction: TxDirection;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description: string;
  referenceId: string;
  performedBy: string;
  createdAt: string;
}

export interface DepositDoc {
  id: string;
  userId: string;
  userName: string;
  userCode: string;
  amount: number;
  method: string;
  senderNumber: string;
  txId: string;
  proofImageUrl: string;
  status: RequestStatus;
  adminNote: string;
  reviewedBy: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface WithdrawalDoc {
  id: string;
  userId: string;
  userName: string;
  userCode: string;
  amount: number;
  method: string;
  accountNumber: string;
  status: RequestStatus;
  adminNote: string;
  reviewedBy: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface NotificationDoc {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  readBy: string[];
  linkTab: string;
  createdAt: string;
}

export interface ReportDoc {
  id: string;
  reporterId: string;
  reporterName: string;
  reporterEmail: string;
  reportKind: 'INAPPROPRIATE' | 'COPYRIGHT' | 'NON_CONSENSUAL' | 'UNDERAGE_SAFETY' | 'OTHER';
  targetType: 'POST' | 'COMMENT' | 'VIDEO' | 'USER';
  targetId: string;
  reason: string;
  details: string;
  ownershipStatement: string;
  status: ReportStatus;
  reviewedBy: string | null;
  adminNote: string;
  createdAt: string;
  reviewedAt: string | null;
}

export interface DepositMethodConfig {
  name: string;
  accountNumber: string;
  type: 'Personal' | 'Merchant' | 'Agent';
  instructions: string;
}

export interface AppSettingsDoc {
  appName: string;
  tagline: string;
  currencySymbol: string;
  currencyCode: string;
  referralBonusAmount: number;
  minDeposit: number;
  minWithdrawal: number;
  depositMethods: DepositMethodConfig[];
  supportContact: string;
  supportEmail: string;
  aboutText: string;
  privacyPolicyText: string;
  termsOfServiceText: string;
  dmcaContactEmail: string;
  announcementsBanner: string;
  ageGateEnabled: boolean;
  registrationOpen: boolean;
  maintenanceMode: boolean;
  defaultVideoAccess: VideoAccessType;
  optionalPreRollAds: boolean;
  guestBrowsingEnabled: boolean;
  primaryAdminPhone: string;
  updatedAt: string;
}

export interface AdminLogDoc {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface SessionDoc {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  userAgent: string;
}

export interface OtpDoc {
  id: string;
  userId: string;
  phone: string;
  codeHash: string;
  salt: string;
  attempts: number;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface PasswordResetDoc {
  id: string;
  userId: string;
  email: string;
  codeHash: string;
  salt: string;
  attempts: number;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface DatabaseSchema {
  users: UserDoc[];
  admins: AdminDoc[];
  categories: CategoryDoc[];
  tasks: TaskDoc[];
  task_submissions: TaskSubmissionDoc[];
  videos: VideoDoc[];
  video_parts: VideoPartDoc[];
  part_unlocks: PartUnlockDoc[];
  downloads: DownloadDoc[];
  reward_nonces: RewardNonceDoc[];
  likes: LikeDoc[];
  views: ViewDoc[];
  favorites: FavoriteDoc[];
  posts: PostDoc[];
  comments: CommentDoc[];
  advertisements: AdvertisementDoc[];
  homepage_banners: HomepageBannerDoc[];
  referrals: ReferralDoc[];
  wallets: WalletDoc[];
  transactions: TransactionDoc[];
  deposits: DepositDoc[];
  withdrawals: WithdrawalDoc[];
  notifications: NotificationDoc[];
  reports: ReportDoc[];
  app_settings: AppSettingsDoc;
  admin_logs: AdminLogDoc[];
  sessions: SessionDoc[];
  otp_codes: OtpDoc[];
  password_resets: PasswordResetDoc[];
}

export interface SafeUser {
  id: string;
  userCode: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  verificationStatus: VerificationStatus;
  role: UserRole;
  status: AccountStatus;
  isGuest: boolean;
  membershipTier: MembershipTier;
  membershipExpiresAt: string | null;
  avatarUrl: string;
  contactInfo: string;
  bio: string;
  referralCode: string;
  referredBy: string | null;
  ageVerified18Plus: boolean;
  isPrimaryAdmin: boolean;
  loginHistory: LoginEvent[];
  watchHistory: WatchHistoryItem[];
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}
