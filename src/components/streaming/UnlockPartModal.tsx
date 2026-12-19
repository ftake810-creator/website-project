import React, {useEffect, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import {apiRequest} from '../../lib/api';

export interface VideoPartClient {
  id: string;
  videoId: string;
  partNumber: number;
  title: string;
  thumbnailUrl: string;
  quality: 'HD' | 'SD';
  duration: string;
  enabled: boolean;
  published: boolean;
  accessMethod: 'FREE' | 'PREMIUM' | 'ADMIN_APPROVED' | 'APPROVED_REWARD';
  accessDurationHours: number;
  requiredSteps: number;
  stepsConfig: {
    stepNumber: number;
    title: string;
    description: string;
    providerName: string;
    verificationType: 'ADMIN_APPROVAL' | 'SIGNED_CALLBACK';
    callbackUrlHint: string;
  }[];
  rewardProviderNote?: string;
  views: number;
  downloadsCount: number;
  unlocksCount: number;
  videoUrl: string;
  hasDownload: boolean;
  unlocked: boolean;
  accessStatus: string;
  completedSteps: number[];
  progressLabel: string;
  expiresAt: string | null;
  remainingSeconds: number | null;
  lockReason: string | null;
  unlockRecordId: string | null;
  nonceToken: string | null;
}

interface UnlockPartModalProps {
  videoId: string;
  videoTitle: string;
  initialPart: VideoPartClient;
  rewardCallbackConfigured: boolean;
  user: Record<string, any> | null;
  onClose: () => void;
  onPartUpdated: (updated: VideoPartClient) => void;
  onPlayPart: (part: VideoPartClient) => void;
  onOpenAuth: () => void;
}

function formatRemaining(sec: number | null): string {
  if (sec === null) return 'Unlimited';
  if (sec <= 0) return 'Expired';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs > 24) {
    const days = Math.floor(hrs / 24);
    return `${days}d ${hrs % 24}h left`;
  }
  if (hrs > 0) return `${hrs}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

export const UnlockPartModal: React.FC<UnlockPartModalProps> = ({
  videoId,
  videoTitle,
  initialPart,
  rewardCallbackConfigured,
  user,
  onClose,
  onPartUpdated,
  onPlayPart,
  onOpenAuth,
}) => {
  const [part, setPart] = useState<VideoPartClient>(initialPart);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    setPart(initialPart);
  }, [initialPart]);

  const totalSteps = Math.max(1, part.requiredSteps || 1);
  const completedCount = part.completedSteps.length;
  const remainingSteps = Math.max(0, totalSteps - completedCount);
  const progressPct = part.unlocked
    ? 100
    : Math.min(100, Math.round((completedCount / totalSteps) * 100));

  const refreshStatus = async () => {
    setChecking(true);
    setErr('');
    try {
      const res = await apiRequest<{part: VideoPartClient}>(
        `/api/multipart/videos/${videoId}/parts/${part.id}/access`
      );
      setPart(res.part);
      onPartUpdated(res.part);
      if (res.part.unlocked) {
        setMsg('Verified access granted! You can now watch and download this part.');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not verify status.');
    } finally {
      setChecking(false);
    }
  };

  const requestAccess = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest<{part: VideoPartClient; message?: string}>(
        `/api/multipart/videos/${videoId}/parts/${part.id}/request-access`,
        {
          method: 'POST',
          body: JSON.stringify({note}),
        }
      );
      setPart(res.part);
      onPartUpdated(res.part);
      if (res.message) setMsg(res.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to start unlock request.');
    } finally {
      setBusy(false);
    }
  };

  const accessBadgeLabel =
    part.accessMethod === 'FREE'
      ? 'Free Access'
      : part.accessMethod === 'PREMIUM'
      ? 'Premium Membership'
      : part.accessMethod === 'ADMIN_APPROVED'
      ? 'Admin Approval'
      : 'Verified Reward Access';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-modal-title"
    >
      <div className="relative w-full max-w-lg rounded-3xl border border-[#ed003b]/65 bg-[#101014] shadow-[0_0_40px_rgba(237,0,59,0.28)] overflow-hidden my-auto">
        {/* Top Glowing Accent Strip */}
        <div className="h-1 w-full bg-gradient-to-r from-[#ed003b] via-[#ff1680] to-[#ed003b]" />

        {/* Header */}
        <div className="px-5 pt-5 pb-4 flex items-start justify-between gap-4 border-b border-white/[0.08]">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#ed003b]/20 border border-[#ed003b]/40 px-2 py-0.5 text-[#ff6b8f]">
                {part.unlocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                <span>{part.unlocked ? 'UNLOCKED' : part.accessStatus}</span>
              </span>
              <span className="rounded-md bg-[#1D1D24] border border-white/10 px-2 py-0.5 text-white font-mono-num">
                {part.quality}
              </span>
              <span className="text-[#9E9EA7] truncate">{accessBadgeLabel}</span>
            </div>
            <h2
              id="unlock-modal-title"
              className="text-xl sm:text-2xl font-bold text-white leading-tight"
            >
              Unlock Video Part {part.partNumber} [{part.quality}]
            </h2>
            <p className="text-xs text-[#9E9EA7] truncate">
              {videoTitle} · {part.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close unlock screen"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-full border border-white/15 bg-[#191920] text-[#C4C4CC] hover:text-white hover:border-[#ed003b] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Dynamic Progress Display */}
          <div className="rounded-2xl border border-[#ed003b]/30 bg-[#17171E] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#9E9EA7]">Unlock Progress</div>
                <div className="text-2xl font-bold font-mono-num text-white mt-0.5">
                  {part.unlocked ? `${totalSteps}/${totalSteps}` : `${completedCount}/${totalSteps}`}
                </div>
              </div>
              <div className="text-right space-y-0.5">
                <div className="text-xs font-semibold text-[#ff6b8f]">
                  {part.unlocked
                    ? 'Ready to Watch'
                    : `${remainingSteps} step${remainingSteps === 1 ? '' : 's'} remaining`}
                </div>
                <div className="inline-flex items-center gap-1 text-[11px] text-[#9E9EA7]">
                  <Clock className="h-3 w-3" />
                  <span>
                    {part.unlocked
                      ? formatRemaining(part.remainingSeconds)
                      : part.accessDurationHours > 0
                      ? `${part.accessDurationHours}h access window`
                      : 'Permanent access'}
                  </span>
                </div>
              </div>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0A0A0D] border border-white/[0.06]">
              <div
                style={{width: `${progressPct}%`}}
                className="h-full rounded-full bg-gradient-to-r from-[#ed003b] to-[#ff1680] transition-all duration-300"
              />
            </div>
          </div>

          {msg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-xs text-[#E5C158]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{msg}</span>
            </div>
          )}
          {err && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#ed003b]/50 bg-[#ed003b]/15 px-4 py-3 text-xs text-[#ff9bb4]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{err}</span>
            </div>
          )}

          {/* Access Method Specific Step Cards */}
          {part.accessMethod === 'PREMIUM' && !part.unlocked ? (
            <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#181512] p-5 text-center space-y-3">
              <Crown className="mx-auto h-9 w-9 text-[#E5C158]" />
              <h3 className="text-base font-bold text-white">Premium Membership Required</h3>
              <p className="text-xs text-[#C4C4CC] leading-relaxed">
                This part is reserved for members with an active Premium tier verified by the server.
              </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-sm font-bold text-[#050505] cursor-pointer"
              >
                {user?.isGuest ? 'Sign In / Upgrade Account' : 'View Membership Status'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {part.stepsConfig.map((step) => {
                const done = part.unlocked || part.completedSteps.includes(step.stepNumber);
                return (
                  <div
                    key={step.stepNumber}
                    className={`rounded-2xl border p-4 flex items-start gap-3.5 transition-all ${
                      done
                        ? 'border-[#D4AF37]/50 bg-[#191611]'
                        : 'border-[#ed003b]/35 bg-[#16161C]'
                    }`}
                  >
                    <div
                      className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center font-mono-num text-sm font-bold ${
                        done
                          ? 'bg-[#D4AF37] text-[#050505]'
                          : 'bg-[#ed003b]/20 border border-[#ed003b]/50 text-[#ff6b8f]'
                      }`}
                    >
                      {done ? <CheckCircle2 className="h-5 w-5" /> : step.stepNumber}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{step.title}</span>
                        {done ? (
                          <span className="text-[11px] font-semibold text-[#E5C158]">Verified</span>
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-[#ff1680] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[#9E9EA7] leading-relaxed">{step.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Server-Side Policy Notice for Approved Reward Mode */}
          {part.accessMethod === 'APPROVED_REWARD' && !part.unlocked && (
            <div className="rounded-xl border border-white/[0.08] bg-[#14141A] p-3.5 flex items-start gap-2.5 text-[11px] text-[#A8A8B3] leading-relaxed">
              <ShieldCheck className="h-4 w-4 text-[#E5C158] shrink-0 mt-0.5" />
              <div>
                <p>
                  For security and publisher compliance, steps unlock only after server-verified confirmation — never via client timers or ordinary Adsterra impressions/clicks/popunders.
                </p>
                {part.nonceToken && (
                  <p className="mt-1.5 font-mono-num text-[#D6D6DC]">
                    Session Token: <span className="text-[#ff6b8f]">{part.nonceToken.slice(0, 12)}...</span>
                  </p>
                )}
                {!rewardCallbackConfigured && (
                  <p className="mt-1.5 text-[#E5C158]">
                    Note: No external reward webhook secret is set yet; an administrator can verify and approve completed steps from the Admin Panel.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Optional note when requesting admin approval */}
          {part.accessMethod === 'ADMIN_APPROVED' && !part.unlocked && part.accessStatus === 'LOCKED' && (
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note for administrator review"
              className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#0A0A0D] px-4 text-sm text-white placeholder:text-[#7D7D87] focus:border-[#ed003b]"
            />
          )}

          {/* Primary Actions */}
          <div className="space-y-2.5 pt-1">
            {part.unlocked ? (
              <button
                type="button"
                onClick={() => onPlayPart(part)}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ed003b] to-[#ff1680] text-sm font-bold text-white shadow-[0_6px_24px_rgba(237,0,59,0.4)] hover:opacity-95 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Watch Part {part.partNumber} [{part.quality}] Now</span>
              </button>
            ) : part.accessMethod !== 'PREMIUM' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy || part.accessStatus === 'PENDING_APPROVAL'}
                  onClick={requestAccess}
                  className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ed003b] to-[#ff1680] px-5 text-sm font-bold text-white shadow-[0_4px_20px_rgba(237,0,59,0.35)] disabled:opacity-50 cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  <span>
                    {busy
                      ? 'Submitting...'
                      : part.accessStatus === 'PENDING_APPROVAL'
                      ? 'Awaiting Approval'
                      : part.accessStatus === 'IN_PROGRESS'
                      ? 'Session Active'
                      : part.accessMethod === 'ADMIN_APPROVED'
                      ? 'Request Access'
                      : 'Start Verified Unlock'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={checking}
                  onClick={refreshStatus}
                  className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#191920] px-5 text-sm font-semibold text-white hover:border-[#ff1680] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
                  <span>{checking ? 'Checking...' : 'Check Status'}</span>
                </button>
              </div>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[42px] rounded-xl border border-white/10 text-xs font-medium text-[#9E9EA7] hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
