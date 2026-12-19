import React, {useEffect, useState} from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Image as ImageIcon,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {apiRequest, fileToDataUrl, uploadImageFile} from '../../lib/api';
import {formatDateTime, statusColorClass} from '../../lib/format';

export const MultiPartAdminManager: React.FC = () => {
  const [subTab, setSubTab] = useState<'stats' | 'parts' | 'records'>('stats');
  const [overview, setOverview] = useState<any>(null);
  const [videos, setVideos] = useState<any[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [parts, setParts] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [uploading, setUploading] = useState(false);

  // Add part form
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [quality, setQuality] = useState<'HD' | 'SD'>('HD');
  const [duration, setDuration] = useState('');
  const [accessMethod, setAccessMethod] = useState<'FREE' | 'PREMIUM' | 'ADMIN_APPROVED' | 'APPROVED_REWARD'>('FREE');
  const [accessDurationHours, setAccessDurationHours] = useState(24);
  const [requiredSteps, setRequiredSteps] = useState(4);
  const [rewardProviderNote, setRewardProviderNote] = useState('');

  // Direct grant form
  const [grantUser, setGrantUser] = useState('');
  const [grantPartId, setGrantPartId] = useState('');
  const [grantHours, setGrantHours] = useState(24);

  const loadOverview = async () => {
    const res = await apiRequest<any>('/api/admin/multipart/overview');
    setOverview(res);
  };

  const loadVideos = async () => {
    const res = await apiRequest<any>('/api/admin/multipart/videos');
    const list = res.videos || [];
    setVideos(list);
    if (!selectedVideoId && list.length > 0) setSelectedVideoId(list[0].id);
  };

  const loadParts = async (vid: string) => {
    if (!vid) return;
    const res = await apiRequest<any>(`/api/admin/multipart/videos/${vid}/parts`);
    setParts(res.parts || []);
  };

  const loadRecords = async (filter: string) => {
    const res = await apiRequest<any>(`/api/admin/multipart/access-records?status=${encodeURIComponent(filter)}`);
    setRecords(res.records || []);
  };

  useEffect(() => {
    loadOverview().catch(() => undefined);
    loadVideos().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (selectedVideoId) loadParts(selectedVideoId).catch(() => undefined);
  }, [selectedVideoId]);

  useEffect(() => {
    if (subTab === 'records') loadRecords(statusFilter).catch(() => undefined);
  }, [subTab, statusFilter]);

  const handleUploadThumb = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      setThumbnailUrl(await uploadImageFile(file));
      setMsg('Part thumbnail uploaded.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Thumbnail upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setErr('Direct upload max is 25 MB. Use an authorized HTTPS URL for larger files.');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{url: string}>('/api/upload/video', {
        method: 'POST',
        body: JSON.stringify({dataUrl}),
      });
      setVideoUrl(res.url);
      if (!downloadUrl) setDownloadUrl(res.url);
      setMsg('Part video file uploaded.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const addPart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVideoId) {
      setErr('Create a video first in Upload Video, then attach parts.');
      return;
    }
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/api/admin/multipart/videos/${selectedVideoId}/parts`, {
        method: 'POST',
        body: JSON.stringify({
          title,
          videoUrl,
          downloadUrl: downloadUrl || videoUrl,
          thumbnailUrl,
          quality,
          duration,
          accessMethod,
          accessDurationHours,
          requiredSteps,
          rewardProviderNote,
          enabled: true,
          published: true,
        }),
      });
      setTitle('');
      setVideoUrl('');
      setDownloadUrl('');
      setThumbnailUrl('');
      setDuration('');
      setMsg('Video part added.');
      await Promise.all([loadParts(selectedVideoId), loadVideos(), loadOverview()]);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not add part.');
    }
  };

  const patchPart = async (id: string, body: Record<string, any>) => {
    await apiRequest(`/api/admin/multipart/parts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    await Promise.all([loadParts(selectedVideoId), loadOverview()]);
  };

  const deletePart = async (id: string) => {
    await apiRequest(`/api/admin/multipart/parts/${id}`, {method: 'DELETE'});
    setMsg('Part removed.');
    await Promise.all([loadParts(selectedVideoId), loadVideos(), loadOverview()]);
  };

  const movePart = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= parts.length) return;
    const next = [...parts];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setParts(next);
    await apiRequest(`/api/admin/multipart/videos/${selectedVideoId}/reorder`, {
      method: 'POST',
      body: JSON.stringify({orderedIds: next.map((p) => p.id)}),
    });
    await loadParts(selectedVideoId);
  };

  const grantRecord = async (id: string) => {
    await apiRequest(`/api/admin/multipart/access-records/${id}/grant`, {method: 'POST', body: JSON.stringify({})});
    setMsg('Access granted.');
    await Promise.all([loadRecords(statusFilter), loadOverview()]);
  };

  const approveNextStep = async (rec: any) => {
    const total = rec.requiredSteps || 1;
    let nextStep = 1;
    while (rec.completedSteps.includes(nextStep) && nextStep <= total) nextStep++;
    await apiRequest(`/api/admin/multipart/access-records/${rec.id}/approve-step`, {
      method: 'POST',
      body: JSON.stringify({stepNumber: nextStep}),
    });
    setMsg(`Approved step ${nextStep}.`);
    await Promise.all([loadRecords(statusFilter), loadOverview()]);
  };

  const revokeRecord = async (id: string) => {
    await apiRequest(`/api/admin/multipart/access-records/${id}/revoke`, {method: 'POST'});
    setMsg('Access revoked immediately.');
    await Promise.all([loadRecords(statusFilter), loadOverview()]);
  };

  const submitDirectGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/admin/multipart/direct-grant', {
        method: 'POST',
        body: JSON.stringify({userIdentifier: grantUser, partId: grantPartId, durationHours: grantHours}),
      });
      setGrantUser('');
      setMsg('Direct part access granted to user.');
      await Promise.all([loadRecords(statusFilter), loadOverview()]);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Direct grant failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/[0.08] bg-[#0D0D10] p-1 w-fit">
        {([
          ['stats', 'Real-Time Stats'],
          ['parts', 'Manage Parts (1–20)'],
          ['records', 'Access Records'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold cursor-pointer ${
              subTab === key ? 'bg-[#ed003b] text-white' : 'text-[#9E9EA7] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-2.5 text-xs text-[#E5C158]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-[#ed003b]/40 bg-[#ed003b]/10 px-4 py-2.5 text-xs text-[#ff8aa8]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {subTab === 'stats' && overview && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['Total Video Views', overview.stats.totalViews],
              ['Total Downloads', overview.stats.totalDownloads],
              ['Total Likes', overview.stats.totalLikes],
              ['Total Comments', overview.stats.totalComments],
              ['Configured Parts', overview.stats.totalParts],
              ['Unlocked Parts', overview.stats.totalUnlockedParts],
              ['Pending Approvals', overview.stats.pendingApprovals],
              ['Unlock Success Rate', `${overview.stats.unlockSuccessRate}%`],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-white/[0.08] bg-[#141418] p-4">
                <div className="text-[11px] text-[#9E9EA7]">{label}</div>
                <div className="mt-1.5 font-mono-num text-xl font-bold text-white">{val}</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[#D4AF37]/30 bg-[#141418] p-4 flex items-start gap-2.5 text-xs text-[#C4C4CC]">
            <ShieldCheck className="h-4 w-4 text-[#E5C158] shrink-0 mt-0.5" />
            <div>
              Reward callback endpoint: <span className="font-mono-num text-white">POST /api/multipart/reward-callback</span>{' '}
              — {overview.rewardCallbackConfigured ? (
                <span className="text-[#E5C158] font-semibold">Webhook secret active</span>
              ) : (
                <span className="text-[#ff8aa8]">Set REWARD_WEBHOOK_SECRET in server env for signed partner callbacks</span>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">Most Downloaded Videos</h3>
              {(overview.mostDownloadedVideos || []).length === 0 ? (
                <p className="text-xs text-[#9E9EA7]">No videos published yet.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] text-xs">
                  {overview.mostDownloadedVideos.map((v: any) => (
                    <div key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-white truncate">{v.title}</span>
                      <span className="font-mono-num text-[#E5C158] shrink-0">{v.downloadsCount} dl · {v.partsCount}p</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">Most Popular Parts</h3>
              {(overview.mostPopularParts || []).length === 0 ? (
                <p className="text-xs text-[#9E9EA7]">No parts configured yet.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] text-xs">
                  {overview.mostPopularParts.map((p: any) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-white truncate">
                        P{p.partNumber}: {p.title} [{p.quality}]
                      </span>
                      <span className="font-mono-num text-[#ff8aa8] shrink-0">
                        {p.views}v · {p.downloadsCount}dl · {p.unlocksCount}u
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'parts' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 space-y-3">
            <label className="block text-xs font-semibold text-[#C4C4CC]">Select Video to Manage Parts</label>
            <select
              value={selectedVideoId}
              onChange={(e) => setSelectedVideoId(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white"
            >
              {videos.length === 0 && <option value="">No videos found — upload one first</option>}
              {videos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title} ({v.partsCount}/20 parts · {v.downloadsCount} downloads)
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={addPart} className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#ed003b]" />
              <span>Add Video Part ({parts.length}/20)</span>
            </h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Part title (e.g. Opening Scene)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white sm:col-span-2" />
              <select value={quality} onChange={(e) => setQuality(e.target.value as 'HD' | 'SD')} className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white">
                <option value="HD">HD Quality</option>
                <option value="SD">SD Quality</option>
              </select>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input required type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="Protected Video URL (https:// or upload below)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
              <input type="url" value={downloadUrl} onChange={(e) => setDownloadUrl(e.target.value)} placeholder="Download URL (optional, defaults to Video URL)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
            </div>
            <div className="grid sm:grid-cols-4 gap-3">
              <select value={accessMethod} onChange={(e) => setAccessMethod(e.target.value as any)} className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-xs text-white sm:col-span-2">
                <option value="FREE">1. Free Access</option>
                <option value="PREMIUM">2. Premium Membership</option>
                <option value="ADMIN_APPROVED">3. Admin-Approved Access</option>
                <option value="APPROVED_REWARD">4. Approved Reward Callback</option>
              </select>
              <input type="number" min={0} max={8760} value={accessDurationHours} onChange={(e) => setAccessDurationHours(Number(e.target.value))} placeholder="Hours (0=∞)" title="Access duration in hours (0 = unlimited)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 font-mono-num text-xs text-white" />
              <input type="number" min={1} max={8} value={requiredSteps} onChange={(e) => setRequiredSteps(Number(e.target.value))} placeholder="Steps (e.g. 4)" title="Required unlock steps (1-8)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 font-mono-num text-xs text-white" />
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="Duration (e.g. 08:25)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 font-mono-num text-xs text-white" />
              <label className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-xs text-[#C4C4CC] cursor-pointer hover:border-[#ed003b]">
                <Upload className="h-4 w-4 text-[#ff1680]" />
                <span>{uploading ? 'Uploading...' : 'Upload MP4/WebM'}</span>
                <input type="file" accept="video/mp4,video/webm,video/ogg" className="hidden" onChange={handleUploadVideoFile} />
              </label>
              <label className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-xs text-[#C4C4CC] cursor-pointer hover:border-[#D4AF37]">
                <ImageIcon className="h-4 w-4 text-[#E5C158]" />
                <span>{thumbnailUrl ? 'Thumb Uploaded' : 'Upload Thumb'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUploadThumb} />
              </label>
            </div>
            {accessMethod === 'APPROVED_REWARD' && (
              <input value={rewardProviderNote} onChange={(e) => setRewardProviderNote(e.target.value)} placeholder="Approved provider note (must explicitly permit incentivized traffic)" className="w-full min-h-[40px] rounded-lg border border-[#D4AF37]/30 bg-[#0D0D10] px-3 text-xs text-white" />
            )}
            <button type="submit" disabled={uploading || !selectedVideoId} className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#ed003b] to-[#ff1680] px-6 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
              Add Part to Video
            </button>
          </form>

          <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
            {parts.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#9E9EA7]">No parts configured for this video yet.</p>
            ) : (
              parts.map((p, idx) => (
                <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold text-white">
                        <Layers className="h-3.5 w-3.5 text-[#ed003b]" />
                        Part {p.partNumber} [{p.quality}]
                      </span>
                      <span className="rounded bg-[#0D0D10] border border-white/10 px-2 py-0.5 text-[10px] text-[#ff8aa8]">
                        {p.accessMethod}
                      </span>
                      <span className="font-mono-num text-[10px] text-[#9E9EA7]">
                        {p.requiredSteps} steps · {p.accessDurationHours === 0 ? '∞' : `${p.accessDurationHours}h`}
                      </span>
                    </div>
                    <div className="text-sm text-white truncate">{p.title}</div>
                    <div className="text-[11px] font-mono-num text-[#9E9EA7]">
                      ID: {p.id} · {p.views} views · {p.downloadsCount} downloads · {p.unlocksCount} unlocks
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button type="button" onClick={() => movePart(idx, -1)} disabled={idx === 0} className="p-1.5 rounded border border-white/15 text-white disabled:opacity-30 cursor-pointer" aria-label="Move up">
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => movePart(idx, 1)} disabled={idx === parts.length - 1} className="p-1.5 rounded border border-white/15 text-white disabled:opacity-30 cursor-pointer" aria-label="Move down">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => patchPart(p.id, {enabled: !p.enabled})} className={`rounded px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${p.enabled ? 'bg-[#D4AF37] text-[#050505]' : 'border border-white/15 text-[#7D7D87]'}`}>
                      {p.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    <button type="button" onClick={() => patchPart(p.id, {published: !p.published})} className={`rounded px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${p.published ? 'bg-[#ed003b] text-white' : 'border border-white/15 text-[#9E9EA7]'}`}>
                      {p.published ? 'Published' : 'Hidden'}
                    </button>
                    <button type="button" onClick={() => deletePart(p.id)} className="p-1.5 text-[#9E9EA7] hover:text-[#ed003b] cursor-pointer" aria-label="Delete part">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'records' && (
        <div className="space-y-5">
          {/* Direct Grant Form */}
          <form onSubmit={submitDirectGrant} className="rounded-2xl border border-[#D4AF37]/30 bg-[#141418] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#E5C158] flex items-center gap-2">
              <Unlock className="h-4 w-4" />
              <span>Manually Grant Part Access</span>
            </h3>
            <div className="grid sm:grid-cols-4 gap-3">
              <input required value={grantUser} onChange={(e) => setGrantUser(e.target.value)} placeholder="User ID, Code (PPG-...), or Email" className="min-h-[40px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-xs text-white sm:col-span-2" />
              <input required value={grantPartId} onChange={(e) => setGrantPartId(e.target.value)} placeholder="Part ID (prt_...)" className="min-h-[40px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 font-mono-num text-xs text-white" />
              <input type="number" min={0} max={8760} value={grantHours} onChange={(e) => setGrantHours(Number(e.target.value))} placeholder="Hours (0=∞)" className="min-h-[40px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 font-mono-num text-xs text-white" />
            </div>
            <button type="submit" className="min-h-[40px] rounded-lg bg-[#D4AF37] px-5 text-xs font-bold text-[#050505] cursor-pointer">
              Grant Access Now
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'PENDING_APPROVAL', 'IN_PROGRESS', 'UNLOCKED', 'REVOKED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[34px] rounded-lg px-3 text-[11px] font-medium cursor-pointer ${
                  statusFilter === st ? 'bg-[#ed003b] text-white' : 'border border-white/10 bg-[#141418] text-[#9E9EA7]'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
            {records.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#9E9EA7]">No access records match this filter.</p>
            ) : (
              records.map((r) => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-white">
                      {r.userName} ({r.userCode}) → Part {r.partNumber}: {r.partTitle} [{r.quality}]
                    </div>
                    <div className="text-[#9E9EA7]">
                      {r.videoTitle} · <span className={statusColorClass(r.status === 'UNLOCKED' ? 'APPROVED' : r.status === 'REVOKED' ? 'REJECTED' : 'PENDING')}>{r.status}</span> ·{' '}
                      <span className="font-mono-num">{(r.completedSteps || []).length}/{r.requiredSteps}</span> · Updated {formatDateTime(r.updatedAt)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {r.status !== 'UNLOCKED' && r.accessMethod === 'APPROVED_REWARD' && (
                      <button type="button" onClick={() => approveNextStep(r)} className="rounded-lg border border-[#D4AF37]/40 px-3 py-1.5 text-[11px] text-[#E5C158] cursor-pointer">
                        Verify Step
                      </button>
                    )}
                    {r.status !== 'UNLOCKED' && (
                      <button type="button" onClick={() => grantRecord(r.id)} className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-[11px] font-bold text-[#050505] cursor-pointer">
                        Grant
                      </button>
                    )}
                    {r.status !== 'REVOKED' && (
                      <button type="button" onClick={() => revokeRecord(r.id)} className="rounded-lg border border-[#ed003b]/50 px-3 py-1.5 text-[11px] text-[#ff8aa8] cursor-pointer">
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
