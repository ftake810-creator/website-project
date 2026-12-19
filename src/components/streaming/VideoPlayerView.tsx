import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Clock,
  Crown,
  Download,
  ExternalLink,
  Eye,
  Flag,
  Heart,
  Layers,
  Lock,
  Maximize,
  MessageSquare,
  Pause,
  Play,
  Reply,
  Send,
  Share2,
  SkipForward,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {ASSETS} from '../../lib/assets';
import {formatDate, formatDateTime, getVideoEmbed, safeHref} from '../../lib/format';
import {AdSlot, type AdUnit} from './AdSlot';
import {UnlockPartModal, type VideoPartClient} from './UnlockPartModal';
import {VideoCard, type PublicVideo} from './VideoCard';

interface VideoPlayerViewProps {
  videoId: string;
  user: Record<string, any> | null;
  onBack: () => void;
  onSelectVideo: (id: string) => void;
  onOpenAuth: () => void;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function formatRemainingShort(sec: number | null): string {
  if (sec === null) return '';
  if (sec <= 0) return 'Expired';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs > 24) return `${Math.floor(hrs / 24)}d left`;
  if (hrs > 0) return `${hrs}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

export const VideoPlayerView: React.FC<VideoPlayerViewProps> = ({
  videoId,
  user,
  onBack,
  onSelectVideo,
  onOpenAuth,
}) => {
  const [data, setData] = useState<{
    video: PublicVideo & {videoUrl: string; downloadsCount: number; partsCount: number};
    nextVideo: PublicVideo | null;
    related: PublicVideo[];
    comments: any[];
    ads: AdUnit[];
  } | null>(null);
  const [parts, setParts] = useState<VideoPartClient[]>([]);
  const [rewardCallbackConfigured, setRewardCallbackConfigured] = useState(false);
  const [activePart, setActivePart] = useState<VideoPartClient | null>(null);
  const [activePartStreamUrl, setActivePartStreamUrl] = useState<string>('');
  const [unlockModalPart, setUnlockModalPart] = useState<VideoPartClient | null>(null);
  const [downloadDrawerOpen, setDownloadDrawerOpen] = useState(false);
  const [downloadingPartId, setDownloadingPartId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Custom HTML5 player state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewReportedRef = useRef(false);
  const watchAccumRef = useRef(0);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);

  // Social state
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<{id: string; name: string} | null>(null);
  const [copied, setCopied] = useState(false);
  const [reportTarget, setReportTarget] = useState<{type: 'VIDEO' | 'COMMENT'; id: string; label: string} | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportKind, setReportKind] = useState<'INAPPROPRIATE' | 'COPYRIGHT' | 'NON_CONSENSUAL' | 'UNDERAGE_SAFETY'>('INAPPROPRIATE');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    setActivePart(null);
    setActivePartStreamUrl('');
    viewReportedRef.current = false;
    watchAccumRef.current = 0;
    try {
      const [res, mp] = await Promise.all([
        apiRequest<any>(`/api/stream/videos/${videoId}`),
        apiRequest<any>(`/api/multipart/videos/${videoId}`).catch(() => null),
      ]);
      if (mp?.video) {
        setData({
          ...res,
          video: {
            ...res.video,
            downloadsCount: mp.video.downloadsCount || 0,
            partsCount: mp.video.partsCount || 0,
            likesCount: mp.video.likesCount,
            commentsCount: mp.video.commentsCount,
          },
          comments: mp.comments || res.comments || [],
        });
        setParts(mp.parts || []);
        setRewardCallbackConfigured(Boolean(mp.rewardCallbackConfigured));
      } else {
        setData({
          ...res,
          video: {
            ...res.video,
            downloadsCount: res.video.downloadsCount || 0,
            partsCount: res.video.partsCount || 0,
          },
        });
        setParts([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load video.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [videoId]);

  const reportGenuineView = async (seconds: number) => {
    if (viewReportedRef.current || seconds < 5) return;
    viewReportedRef.current = true;
    try {
      const res = await apiRequest<any>(`/api/stream/videos/${videoId}/view`, {
        method: 'POST',
        body: JSON.stringify({watchSeconds: seconds}),
      });
      if (res.counted) {
        setData((prev) =>
          prev ? {...prev, video: {...prev.video, views: res.views}} : prev
        );
      }
    } catch {
      // ignore view tracking errors
    }
  };

  const currentStreamUrl = activePart ? activePartStreamUrl : data?.video?.videoUrl || '';
  const isCurrentUnlocked = activePart ? Boolean(activePart.unlocked && activePartStreamUrl) : Boolean(data?.video?.unlocked);

  useEffect(() => {
    if (!isCurrentUnlocked || !currentStreamUrl) return;
    const embed = getVideoEmbed(currentStreamUrl);
    if (embed.kind !== 'youtube') return;
    const timer = setTimeout(() => reportGenuineView(6), 6000);
    return () => clearTimeout(timer);
  }, [data?.video?.id, currentStreamUrl, isCurrentUnlocked]);

  const playSelectedPart = async (part: VideoPartClient) => {
    setError('');
    if (!part.unlocked) {
      setUnlockModalPart(part);
      return;
    }
    try {
      const res = await apiRequest<{videoUrl: string; expiresAt: string | null; remainingSeconds: number | null}>(
        `/api/multipart/videos/${videoId}/parts/${part.id}/play`,
        {method: 'POST'}
      );
      setActivePart({
        ...part,
        videoUrl: res.videoUrl,
        expiresAt: res.expiresAt,
        remainingSeconds: res.remainingSeconds,
      });
      setActivePartStreamUrl(res.videoUrl);
      setUnlockModalPart(null);
      setCurrentTime(0);
      watchAccumRef.current = 0;
      viewReportedRef.current = false;
      window.scrollTo({top: 0, behavior: 'smooth'});
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Unable to start playback.');
      setUnlockModalPart(part);
    }
  };

  const updatePartInState = (updated: VideoPartClient) => {
    setParts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    if (activePart?.id === updated.id) setActivePart(updated);
  };

  const downloadPart = async (part: VideoPartClient) => {
    if (!part.unlocked) {
      setDownloadDrawerOpen(false);
      setUnlockModalPart(part);
      return;
    }
    setDownloadingPartId(part.id);
    setDownloadProgress(0);
    try {
      const res = await apiRequest<{
        mode: 'stream' | 'external';
        downloadUrl: string;
        filename: string;
        downloadsCount: number;
        videoDownloadsCount: number;
      }>(`/api/multipart/videos/${videoId}/parts/${part.id}/download`, {method: 'POST'});

      // Update live counts from real DB response
      setParts((prev) =>
        prev.map((p) => (p.id === part.id ? {...p, downloadsCount: res.downloadsCount} : p))
      );
      setData((prev) =>
        prev ? {...prev, video: {...prev.video, downloadsCount: res.videoDownloadsCount}} : prev
      );

      if (res.mode === 'stream') {
        const response = await fetch(res.downloadUrl);
        if (!response.ok) throw new Error('Download stream failed.');
        const total = Number(response.headers.get('content-length') || 0);
        const reader = response.body?.getReader();
        if (reader) {
          const chunks: Uint8Array[] = [];
          let received = 0;
          while (true) {
            const {done, value} = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.length;
              if (total > 0) setDownloadProgress(Math.round((received / total) * 100));
            }
          }
          const blob = new Blob(chunks as BlobPart[]);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = res.filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        } else {
          const a = document.createElement('a');
          a.href = res.downloadUrl;
          a.download = res.filename;
          a.click();
        }
        setNotice(`Download started: ${part.title} [${part.quality}]`);
      } else {
        const safe = safeHref(res.downloadUrl);
        if (safe) {
          const a = document.createElement('a');
          a.href = safe;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setNotice(`Opened download link for ${part.title}.`);
        }
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Download failed.');
    } finally {
      setDownloadingPartId(null);
      setDownloadProgress(0);
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => undefined);
    else el.pause();
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  };

  const handleSpeedChange = (val: number) => {
    setSpeed(val);
    if (videoRef.current) videoRef.current.playbackRate = val;
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = videoRef.current;
    if (!el) return;
    const t = Number(e.target.value);
    el.currentTime = t;
    setCurrentTime(t);
  };

  const toggleFullscreen = () => {
    const node = containerRef.current;
    if (!node) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else node.requestFullscreen?.().catch(() => undefined);
  };

  const toggleLike = async () => {
    const res = await apiRequest<any>(`/api/stream/videos/${videoId}/like`, {method: 'POST'});
    setData((prev) =>
      prev
        ? {
            ...prev,
            video: {...prev.video, likedByMe: res.likedByMe, likesCount: res.likesCount},
          }
        : prev
    );
  };

  const toggleFavorite = async () => {
    const res = await apiRequest<any>(`/api/stream/videos/${videoId}/favorite`, {method: 'POST'});
    setData((prev) =>
      prev ? {...prev, video: {...prev.video, favoritedByMe: res.favoritedByMe}} : prev
    );
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/?v=${encodeURIComponent(videoId)}`;
    try {
      if (navigator.share) await navigator.share({title: data?.video.title, url});
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // ignore cancelled share
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = commentText.trim();
    if (!content) return;
    const res = await apiRequest<any>(`/api/stream/videos/${videoId}/comments`, {
      method: 'POST',
      body: JSON.stringify({content, parentId: replyTo?.id || null}),
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            video: {...prev.video, commentsCount: res.commentsCount},
            comments: [...prev.comments, res.comment],
          }
        : prev
    );
    setCommentText('');
    setReplyTo(null);
  };

  const toggleCommentLike = async (commentId: string) => {
    const res = await apiRequest<{likedByMe: boolean; likesCount: number}>(
      `/api/stream/comments/${commentId}/like`,
      {method: 'POST'}
    );
    setData((prev) =>
      prev
        ? {
            ...prev,
            comments: prev.comments.map((c) =>
              c.id === commentId ? {...c, likedByMe: res.likedByMe, likesCount: res.likesCount} : c
            ),
          }
        : prev
    );
  };

  const deleteComment = async (id: string) => {
    await apiRequest(`/api/stream/comments/${id}`, {method: 'DELETE'});
    setData((prev) =>
      prev
        ? {
            ...prev,
            comments: prev.comments.filter((c) => c.id !== id && c.parentId !== id),
            video: {
              ...prev.video,
              commentsCount: Math.max(0, prev.comments.filter((c) => c.id !== id && c.parentId !== id).length),
            },
          }
        : prev
    );
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    await apiRequest('/api/stream/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        reportKind,
        reason: reportReason,
      }),
    });
    setReportTarget(null);
    setReportReason('');
    setNotice('Report queued for moderation review.');
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="aspect-video w-full rounded-2xl bg-[#141418]" />
        <div className="h-32 rounded-2xl bg-[#141418]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm text-[#9E9EA7] hover:text-white cursor-pointer">
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
        <div className="rounded-2xl border border-[#ed003b]/40 bg-[#ed003b]/10 p-6 text-sm text-[#ff8aa8]">
          {error || 'Video unavailable.'}
        </div>
      </div>
    );
  }

  const {video, related, nextVideo, comments, ads} = data;
  const embed = getVideoEmbed(currentStreamUrl);
  const topComments = comments.filter((c) => !c.parentId);
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const hasParts = parts.length > 0;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#9E9EA7] hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Browse</span>
      </button>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-xs text-[#E5C158]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {/* Player / Large Thumbnail Stage */}
          <div
            ref={containerRef}
            className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-black aspect-video w-full"
          >
            {hasParts && !activePart ? (
              <div className="relative h-full w-full flex flex-col items-center justify-end p-5 sm:p-7 text-center">
                <img
                  src={safeHref(video.thumbnailUrl) || ASSETS.videoFallback}
                  alt={video.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />
                <div className="relative z-10 w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-md bg-[#ed003b] px-2 py-0.5 text-[10px] font-bold text-white mb-2">
                      <Layers className="h-3 w-3" />
                      <span>{parts.length} Video Parts Available</span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-white line-clamp-2">{video.title}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const first = parts[0];
                      if (first) {
                        if (first.unlocked) playSelectedPart(first);
                        else setUnlockModalPart(first);
                      }
                    }}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ed003b] to-[#ff1680] px-6 text-sm font-bold text-white shadow-[0_6px_24px_rgba(237,0,59,0.4)] cursor-pointer shrink-0"
                  >
                    {parts[0]?.unlocked ? (
                      <>
                        <Play className="h-4 w-4 fill-current" />
                        <span>Play Part 1</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-4 w-4" />
                        <span>Unlock Part 1</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : !isCurrentUnlocked ? (
              <div className="relative h-full w-full flex flex-col items-center justify-center p-6 text-center">
                <img
                  src={safeHref(video.thumbnailUrl) || ASSETS.videoFallback}
                  alt={video.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-25 blur-sm"
                />
                <div className="relative z-10 max-w-md space-y-3">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#ed003b]/20 border border-[#ed003b]/50">
                    {video.isPremium ? (
                      <Crown className="h-7 w-7 text-[#E5C158]" />
                    ) : (
                      <Lock className="h-7 w-7 text-[#ff1680]" />
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-white">
                    {video.isPremium ? 'Premium Video Locked' : 'Member Access Required'}
                  </h2>
                  <p className="text-sm text-[#C4C4CC]">
                    {video.lockReason || 'Upgrade or sign in to unlock playback.'}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="min-h-[44px] rounded-xl bg-[#ed003b] px-6 text-sm font-semibold text-white hover:bg-[#c90032] cursor-pointer"
                  >
                    {user?.isGuest ? 'Sign In / Register' : 'View Account & Access'}
                  </button>
                </div>
              </div>
            ) : embed.kind === 'youtube' ? (
              <iframe
                src={embed.src}
                title={activePart?.title || video.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            ) : embed.kind === 'video' ? (
              <div className="relative h-full w-full">
                <video
                  ref={videoRef}
                  src={embed.src}
                  poster={safeHref(activePart?.thumbnailUrl || video.thumbnailUrl) || undefined}
                  playsInline
                  onClick={togglePlay}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                  onTimeUpdate={(e) => {
                    const ct = e.currentTarget.currentTime || 0;
                    setCurrentTime(ct);
                    if (playing && ct > watchAccumRef.current) {
                      watchAccumRef.current = ct;
                      if (ct >= 5) reportGenuineView(ct);
                    }
                  }}
                  onEnded={() => {
                    setPlaying(false);
                    if (activePart) {
                      const idx = parts.findIndex((p) => p.id === activePart.id);
                      const nextPart = parts[idx + 1];
                      if (nextPart && nextPart.unlocked) playSelectedPart(nextPart);
                    } else if (nextVideo) {
                      onSelectVideo(nextVideo.id);
                    }
                  }}
                  className="h-full w-full object-contain bg-black cursor-pointer"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-4 pt-8 pb-3 space-y-2">
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    step={0.1}
                    value={currentTime}
                    onChange={handleSeek}
                    aria-label="Seek video progress"
                    className="w-full h-1.5 accent-[#ed003b] cursor-pointer"
                  />
                  <div className="flex items-center justify-between gap-3 text-white text-xs">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={togglePlay} aria-label="Play or pause" className="p-1.5 hover:text-[#ff1680] cursor-pointer">
                        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                      </button>
                      {nextVideo && !activePart && (
                        <button type="button" onClick={() => onSelectVideo(nextVideo.id)} aria-label="Next video" className="p-1.5 hover:text-[#ff1680] cursor-pointer">
                          <SkipForward className="h-4 w-4" />
                        </button>
                      )}
                      <button type="button" onClick={toggleMute} aria-label="Mute or unmute" className="p-1.5 hover:text-[#ff1680] cursor-pointer">
                        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>
                      <span className="font-mono-num text-[11px] text-[#D6D6DC]">
                        {formatSeconds(currentTime)} / {formatSeconds(duration)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={speed}
                        onChange={(e) => handleSpeedChange(Number(e.target.value))}
                        aria-label="Playback speed"
                        className="rounded bg-black/70 border border-white/20 px-1.5 py-0.5 text-[11px] text-white"
                      >
                        {[0.75, 1, 1.25, 1.5, 2].map((s) => (
                          <option key={s} value={s}>{s}x</option>
                        ))}
                      </select>
                      <span className="rounded bg-[#ed003b]/80 px-1.5 py-0.5 text-[10px] font-semibold">
                        {activePart?.quality || (video.isHD ? 'HD' : 'SD')}
                      </span>
                      <button type="button" onClick={toggleFullscreen} aria-label="Fullscreen" className="p-1.5 hover:text-[#ff1680] cursor-pointer">
                        <Maximize className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : embed.src ? (
              <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center gap-3">
                <p className="text-sm text-[#C4C4CC]">Open authorized stream source to play.</p>
                <a
                  href={embed.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => reportGenuineView(5)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#ed003b] px-5 py-2.5 text-sm font-semibold text-white"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Open Stream</span>
                </a>
              </div>
            ) : null}
          </div>

          {activePart && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#ed003b]/35 bg-[#ed003b]/10 px-4 py-2.5 text-xs">
              <div className="text-white font-medium truncate">
                Now Playing: Part {activePart.partNumber} — {activePart.title} [{activePart.quality}]
              </div>
              {activePart.remainingSeconds !== null && (
                <span className="inline-flex items-center gap-1 text-[#ff8aa8] shrink-0 font-mono-num">
                  <Clock className="h-3.5 w-3.5" />
                  {formatRemainingShort(activePart.remainingSeconds)}
                </span>
              )}
            </div>
          )}

          {/* Video Details & Real-Time Metrics */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#9E9EA7]">
                <span className="text-[#ff1680] font-semibold">{video.category}</span>
                {video.isHD && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-white font-medium">HD</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Uploaded {formatDate(video.publishedAt)}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white leading-snug">{video.title}</h1>
            </div>

            {/* Real-Time Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                {icon: Eye, label: 'Views', value: video.views},
                {icon: Download, label: 'Downloads', value: video.downloadsCount || 0},
                {icon: Heart, label: 'Likes', value: video.likesCount},
                {icon: MessageSquare, label: 'Comments', value: comments.length},
                {icon: Layers, label: 'Parts', value: hasParts ? parts.length : 1},
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-white/[0.06] bg-[#0D0D10] px-3 py-2.5 flex items-center gap-2.5"
                  >
                    <Icon className="h-4 w-4 text-[#ff1680] shrink-0" />
                    <div className="min-w-0">
                      <div className="font-mono-num text-sm font-bold text-white leading-none">
                        {Number(stat.value).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-[#9E9EA7] mt-0.5">{stat.label}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Primary Action Buttons */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 border-y border-white/[0.06] py-3">
              <button
                type="button"
                onClick={toggleLike}
                className={`min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold cursor-pointer transition-colors ${
                  video.likedByMe
                    ? 'bg-[#ed003b] text-white'
                    : 'border border-white/15 bg-[#0D0D10] text-white hover:border-[#ed003b]'
                }`}
              >
                <Heart className={`h-4 w-4 ${video.likedByMe ? 'fill-current' : ''}`} />
                <span>{video.likedByMe ? 'Liked' : 'Like'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (hasParts) {
                    setDownloadDrawerOpen(true);
                  } else if (video.unlocked && video.videoUrl) {
                    const safe = safeHref(video.videoUrl);
                    if (safe) {
                      const a = document.createElement('a');
                      a.href = safe;
                      a.target = '_blank';
                      a.rel = 'noopener noreferrer';
                      a.click();
                    }
                  } else {
                    onOpenAuth();
                  }
                }}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ed003b] to-[#ff1680] px-4 text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Download</span>
              </button>

              <button
                type="button"
                onClick={toggleFavorite}
                className={`min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl px-4 text-xs font-medium cursor-pointer transition-colors ${
                  video.favoritedByMe
                    ? 'border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#E5C158]'
                    : 'border border-white/15 bg-[#0D0D10] text-white hover:border-[#D4AF37]'
                }`}
              >
                <Bookmark className={`h-4 w-4 ${video.favoritedByMe ? 'fill-current' : ''}`} />
                <span>{video.favoritedByMe ? 'Saved' : 'Save Later'}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0D0D10] px-4 text-xs font-medium text-white hover:border-[#ff1680] cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4 text-[#E5C158]" /> : <Share2 className="h-4 w-4" />}
                <span>{copied ? 'Copied' : 'Share'}</span>
              </button>

              <button
                type="button"
                onClick={() => setReportTarget({type: 'VIDEO', id: videoId, label: video.title})}
                className="col-span-2 sm:col-span-1 sm:ml-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0D0D10] px-4 text-xs font-medium text-[#9E9EA7] hover:text-[#ed003b] cursor-pointer"
              >
                <Flag className="h-4 w-4" />
                <span>Report</span>
              </button>
            </div>

            {video.description && (
              <p className="text-sm text-[#C4C4CC] leading-relaxed whitespace-pre-wrap">
                {video.description}
              </p>
            )}
          </div>

          {/* Multi-Part Video Selector */}
          {hasParts && (
            <section className="rounded-2xl border border-[#ed003b]/35 bg-[#101014] p-5 space-y-4 shadow-[0_0_24px_rgba(237,0,59,0.12)]">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Layers className="h-5 w-5 text-[#ed003b]" />
                  <span>Video Parts ({parts.length})</span>
                </h2>
                <span className="text-xs text-[#9E9EA7] font-mono-num">
                  {parts.filter((p) => p.unlocked).length}/{parts.length} Unlocked
                </span>
              </div>

              <div className="space-y-3">
                {parts.map((part) => {
                  const thumb = safeHref(part.thumbnailUrl || video.thumbnailUrl) || ASSETS.videoFallback;
                  const isActive = activePart?.id === part.id;
                  return (
                    <div
                      key={part.id}
                      className={`rounded-2xl border p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3.5 transition-all ${
                        isActive
                          ? 'border-[#ff1680] bg-[#1a1016]'
                          : part.unlocked
                          ? 'border-[#D4AF37]/35 bg-[#16161C]'
                          : 'border-[#ed003b]/35 bg-[#141418]'
                      }`}
                    >
                      <div className="relative w-full sm:w-32 aspect-video shrink-0 overflow-hidden rounded-xl bg-black">
                        <img src={thumb} alt={part.title} className="h-full w-full object-cover opacity-85" />
                        <span className="absolute top-1.5 left-1.5 rounded bg-[#ed003b] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {part.quality}
                        </span>
                        {part.duration && (
                          <span className="absolute bottom-1 right-1.5 rounded bg-black/80 px-1 py-0.5 text-[10px] font-mono-num text-white">
                            {part.duration}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-white">
                            Part {part.partNumber}
                          </span>
                          <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            part.unlocked
                              ? 'bg-[#D4AF37]/20 text-[#E5C158]'
                              : 'bg-[#ed003b]/20 text-[#ff8aa8]'
                          }`}>
                            {part.unlocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                            {part.unlocked ? 'Unlocked' : 'Locked'}
                          </span>
                          {!part.unlocked && part.requiredSteps > 1 && (
                            <span className="font-mono-num text-[11px] text-[#ff6b8f]">
                              {part.progressLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-medium text-[#F5F5F7] truncate">{part.title}</div>
                        <div className="text-[11px] text-[#9E9EA7] flex flex-wrap gap-2">
                          <span className="font-mono-num">{part.downloadsCount} downloads</span>
                          {part.unlocked && part.remainingSeconds !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#E5C158]">{formatRemainingShort(part.remainingSeconds)}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => (part.unlocked ? playSelectedPart(part) : setUnlockModalPart(part))}
                          className={`min-h-[42px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold cursor-pointer ${
                            part.unlocked
                              ? 'bg-[#D4AF37] text-[#050505] hover:bg-[#E5C158]'
                              : 'bg-gradient-to-r from-[#ed003b] to-[#ff1680] text-white'
                          }`}
                        >
                          {part.unlocked ? <Play className="h-3.5 w-3.5 fill-current" /> : <Lock className="h-3.5 w-3.5" />}
                          <span>{part.unlocked ? 'Watch' : 'Unlock'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadPart(part)}
                          aria-label={`Download Part ${part.partNumber}`}
                          disabled={downloadingPartId === part.id}
                          className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border cursor-pointer ${
                            part.unlocked
                              ? 'border-white/20 bg-[#0D0D10] text-white hover:border-[#ed003b]'
                              : 'border-white/10 bg-[#0D0D10] text-[#7D7D87]'
                          }`}
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <AdSlot ads={ads} placement="VIDEO_DETAIL" />

          {/* Complete Comments System */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 space-y-5">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#ff1680]" />
              <span>Comments ({comments.length})</span>
            </h2>

            <form onSubmit={submitComment} className="space-y-2">
              {replyTo && (
                <div className="flex items-center justify-between text-xs text-[#ff1680]">
                  <span>Replying to {replyTo.name}</span>
                  <button type="button" onClick={() => setReplyTo(null)} className="hover:underline cursor-pointer">
                    Cancel
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={replyTo ? 'Write a reply...' : 'Add a comment...'}
                  className="flex-1 min-h-[44px] rounded-xl border border-white/10 bg-[#0D0D10] px-4 text-sm text-white placeholder:text-[#7D7D87] focus:border-[#ed003b]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#ed003b] px-4 text-white hover:bg-[#c90032] cursor-pointer"
                  aria-label="Send comment"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>

            {topComments.length === 0 ? (
              <p className="text-sm text-[#9E9EA7]">No comments yet. Be the first to comment.</p>
            ) : (
              <div className="space-y-4">
                {topComments.map((c) => {
                  const replies = comments.filter((r) => r.parentId === c.id);
                  const canDelete = isAdmin || user?.id === c.userId;
                  return (
                    <div key={c.id} className="space-y-2.5">
                      <div className="rounded-xl bg-[#0D0D10] p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-white">{c.authorName}</span>
                            {c.authorRole === 'SUPER_ADMIN' && (
                              <span className="text-[#E5C158] font-medium">👑 SUPER ADMIN</span>
                            )}
                            <span className="text-[#7D7D87]">{formatDateTime(c.createdAt)}</span>
                          </div>
                        </div>
                        <p className="text-sm text-[#E5E5EA] leading-relaxed">{c.content}</p>
                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#9E9EA7]">
                          <button
                            type="button"
                            onClick={() => toggleCommentLike(c.id)}
                            className={`inline-flex items-center gap-1 cursor-pointer ${
                              c.likedByMe ? 'text-[#ed003b] font-semibold' : 'hover:text-white'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${c.likedByMe ? 'fill-current' : ''}`} />
                            <span className="font-mono-num">{c.likesCount || 0}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyTo({id: c.id, name: c.authorName})}
                            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                          >
                            <Reply className="h-3.5 w-3.5" />
                            <span>Reply</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportTarget({type: 'COMMENT', id: c.id, label: c.content.slice(0, 40)})}
                            className="inline-flex items-center gap-1 hover:text-[#ff8aa8] cursor-pointer"
                          >
                            <Flag className="h-3 w-3" />
                            <span>Report</span>
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => deleteComment(c.id)}
                              aria-label="Delete comment"
                              className="inline-flex items-center gap-1 hover:text-[#ed003b] cursor-pointer ml-auto"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {replies.length > 0 && (
                        <div className="ml-5 sm:ml-7 space-y-2">
                          {replies.map((r) => (
                            <div key={r.id} className="rounded-xl bg-[#0D0D10]/70 border border-white/[0.04] p-3 space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-white">{r.authorName}</span>
                                  <span className="text-[#7D7D87]">{formatDateTime(r.createdAt)}</span>
                                </div>
                              </div>
                              <p className="text-sm text-[#D6D6DC]">{r.content}</p>
                              <div className="flex items-center gap-4 text-[11px] text-[#9E9EA7]">
                                <button
                                  type="button"
                                  onClick={() => toggleCommentLike(r.id)}
                                  className={`inline-flex items-center gap-1 cursor-pointer ${
                                    r.likedByMe ? 'text-[#ed003b] font-semibold' : 'hover:text-white'
                                  }`}
                                >
                                  <Heart className={`h-3 w-3 ${r.likedByMe ? 'fill-current' : ''}`} />
                                  <span className="font-mono-num">{r.likesCount || 0}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReportTarget({type: 'COMMENT', id: r.id, label: r.content.slice(0, 40)})}
                                  className="hover:text-[#ff8aa8] cursor-pointer"
                                >
                                  Report
                                </button>
                                {(isAdmin || user?.id === r.userId) && (
                                  <button
                                    type="button"
                                    onClick={() => deleteComment(r.id)}
                                    aria-label="Delete reply"
                                    className="hover:text-[#ed003b] cursor-pointer ml-auto"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          <AdSlot ads={ads} placement="SIDEBAR" />
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-white">Related Videos</h2>
            {related.length === 0 ? (
              <p className="text-xs text-[#9E9EA7]">More videos will appear here as your catalog grows.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                {related.map((rv) => (
                  <VideoCard key={rv.id} video={rv} onSelect={onSelectVideo} />
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Multi-Part Glowing Unlock Modal */}
      {unlockModalPart && (
        <UnlockPartModal
          videoId={videoId}
          videoTitle={video.title}
          initialPart={unlockModalPart}
          rewardCallbackConfigured={rewardCallbackConfigured}
          user={user}
          onClose={() => setUnlockModalPart(null)}
          onPartUpdated={updatePartInState}
          onPlayPart={playSelectedPart}
          onOpenAuth={onOpenAuth}
        />
      )}

      {/* Download Parts Drawer Modal */}
      {downloadDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#ed003b]/50 bg-[#121216] p-5 space-y-4 shadow-[0_0_32px_rgba(237,0,59,0.2)]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Download className="h-5 w-5 text-[#ff1680]" />
                <span>Download Video Parts</span>
              </h3>
              <button type="button" onClick={() => setDownloadDrawerOpen(false)} className="p-1 text-[#9E9EA7] hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
              {parts.map((p) => (
                <div key={p.id} className="rounded-xl border border-white/[0.08] bg-[#191920] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        Part {p.partNumber}: {p.title} [{p.quality}]
                      </div>
                      <div className="text-[11px] text-[#9E9EA7] font-mono-num">
                        {p.unlocked ? 'Unlocked · Ready' : `Locked (${p.progressLabel})`} · {p.downloadsCount} downloads
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingPartId === p.id}
                      onClick={() => downloadPart(p)}
                      className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer ${
                        p.unlocked
                          ? 'bg-gradient-to-r from-[#ed003b] to-[#ff1680] text-white'
                          : 'border border-white/15 text-[#ff8aa8]'
                      }`}
                    >
                      {downloadingPartId === p.id
                        ? 'Downloading...'
                        : p.unlocked
                        ? 'Download'
                        : 'Unlock'}
                    </button>
                  </div>
                  {downloadingPartId === p.id && downloadProgress > 0 && (
                    <div className="h-1.5 w-full rounded-full bg-black overflow-hidden">
                      <div
                        style={{width: `${downloadProgress}%`}}
                        className="h-full bg-gradient-to-r from-[#ed003b] to-[#ff1680]"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Report Modal (Video or Comment) */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={submitReport} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#141418] p-6 space-y-4">
            <h3 className="text-lg font-semibold text-white">
              Report {reportTarget.type === 'COMMENT' ? 'Comment' : 'Video'}
            </h3>
            <p className="text-xs text-[#9E9EA7] truncate">{reportTarget.label}</p>
            <select
              value={reportKind}
              onChange={(e) => setReportKind(e.target.value as any)}
              className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white"
            >
              <option value="INAPPROPRIATE">Inappropriate Content</option>
              <option value="COPYRIGHT">Copyright / DMCA Violation</option>
              <option value="NON_CONSENSUAL">Non-Consensual Content</option>
              <option value="UNDERAGE_SAFETY">Underage / Safety Concern</option>
            </select>
            <input
              type="text"
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain why you are reporting this content"
              className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs text-[#C4C4CC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#ed003b] px-4 text-xs font-semibold text-white cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
