import React, {useEffect, useState} from 'react';
import {
  BarChart3,
  Crown,
  Film,
  Flag,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  Settings,
  Shield,
  Sliders,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {apiRequest, fileToDataUrl, uploadImageFile} from '../../lib/api';
import {formatDate, formatDateTime, statusColorClass} from '../../lib/format';
import {SuperAdminBadge} from '../SuperAdminBadge';
import {AdminUsersTab} from './AdminUsersTab';
import {AdsterraManager} from './AdsterraManager';
import {MultiPartAdminManager} from './MultiPartAdminManager';

type AdminSection =
  | 'overview'
  | 'videos'
  | 'multipart'
  | 'upload'
  | 'categories'
  | 'users'
  | 'comments'
  | 'analytics'
  | 'ads'
  | 'slider'
  | 'banners'
  | 'premium'
  | 'reports'
  | 'settings'
  | 'security';

interface StreamingAdminDashboardProps {
  user: Record<string, any>;
  currencySymbol: string;
  onLogout: () => void;
  onSettingsUpdated?: (s: any) => void;
}

export const StreamingAdminDashboard: React.FC<StreamingAdminDashboardProps> = ({
  user,
  currencySymbol,
  onLogout,
  onSettingsUpdated,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [dashboard, setDashboard] = useState<any>(null);
  const [videos, setVideos] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [banners, setBanners] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [admins, setAdmins] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [premiumUsers, setPremiumUsers] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Upload Video form
  const [vTitle, setVTitle] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vCategory, setVCategory] = useState('General');
  const [vDuration, setVDuration] = useState('');
  const [vTags, setVTags] = useState('');
  const [vSourceType, setVSourceType] = useState<'URL' | 'UPLOAD'>('URL');
  const [vUrl, setVUrl] = useState('');
  const [vThumb, setVThumb] = useState('');
  const [vIsHD, setVIsHD] = useState(true);
  const [vIsPremium, setVIsPremium] = useState(false);
  const [vIsFeatured, setVIsFeatured] = useState(false);
  const [vAccessType, setVAccessType] = useState<'FREE' | 'MEMBERSHIP' | 'PREMIUM'>('FREE');
  const [vConsent, setVConsent] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Category & Banner forms
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [bnrTitle, setBnrTitle] = useState('');
  const [bnrSub, setBnrSub] = useState('');
  const [bnrCta, setBnrCta] = useState('Explore');
  const [bnrUrl, setBnrUrl] = useState('');
  const [bnrImg, setBnrImg] = useState('');

  const loadSection = async (s: AdminSection) => {
    setErr('');
    try {
      if (s === 'overview') setDashboard(await apiRequest<any>('/api/admin/dashboard'));
      if (s === 'videos' || s === 'slider') {
        const res = await apiRequest<any>('/api/admin/videos');
        setVideos(res.videos || []);
      }
      if (s === 'upload' || s === 'categories') {
        const res = await apiRequest<any>('/api/admin/categories');
        setCategories(res.categories || []);
      }
      if (s === 'comments') setComments((await apiRequest<any>('/api/admin/comments')).comments || []);
      if (s === 'analytics') setAnalytics(await apiRequest<any>('/api/admin/analytics'));
      if (s === 'banners') setBanners((await apiRequest<any>('/api/admin/banners')).banners || []);
      if (s === 'reports') setReports((await apiRequest<any>('/api/admin/reports')).reports || []);
      if (s === 'settings') setSettings((await apiRequest<any>('/api/admin/settings')).settings);
      if (s === 'security') {
        const [aRes, lRes] = await Promise.all([
          apiRequest<any>('/api/admin/admins'),
          apiRequest<any>('/api/admin/logs'),
        ]);
        setAdmins(aRes.admins || []);
        setLogs(lRes.logs || []);
      }
      if (s === 'premium') {
        const res = await apiRequest<any>('/api/admin/users');
        setPremiumUsers(res.users || []);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load admin data.');
    }
  };

  useEffect(() => {
    loadSection(section);
  }, [section]);

  if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
    return (
      <div className="rounded-2xl border border-[#ed003b]/40 bg-[#ed003b]/10 p-10 text-center space-y-2">
        <Shield className="mx-auto h-8 w-8 text-[#ed003b]" />
        <h2 className="text-lg font-bold text-white">Restricted Admin Console</h2>
        <p className="text-sm text-[#ff8aa8]">
          Only server-verified owner/administrators can access this console.
        </p>
      </div>
    );
  }

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setErr('Direct upload max is 25 MB. Use an authorized HTTPS video URL for larger files.');
      return;
    }
    setUploading(true);
    setErr('');
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{url: string}>('/api/upload/video', {
        method: 'POST',
        body: JSON.stringify({dataUrl}),
      });
      setVUrl(res.url);
      setVSourceType('UPLOAD');
      setMsg('Video file uploaded securely.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>, setter: (u: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      setter(await uploadImageFile(file));
      setMsg('Image uploaded.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const publishVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/admin/stream/videos', {
        method: 'POST',
        body: JSON.stringify({
          title: vTitle,
          description: vDesc,
          category: vCategory,
          duration: vDuration,
          tags: vTags,
          videoUrl: vUrl,
          sourceType: vSourceType,
          thumbnailUrl: vThumb,
          isHD: vIsHD,
          isPremium: vIsPremium || vAccessType === 'PREMIUM',
          isFeatured: vIsFeatured,
          accessType: vAccessType,
          consentConfirmed: vConsent,
          status: 'PUBLISHED',
        }),
      });
      setVTitle('');
      setVDesc('');
      setVDuration('');
      setVTags('');
      setVUrl('');
      setVThumb('');
      setVConsent(false);
      setMsg('Video published to streaming catalog.');
      setSection('videos');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not publish video.');
    }
  };

  const patchVideo = async (id: string, body: Record<string, any>) => {
    await apiRequest(`/api/admin/stream/videos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    await loadSection(section);
  };

  const deleteVideo = async (id: string) => {
    await apiRequest(`/api/admin/videos/${id}`, {method: 'DELETE'});
    setMsg('Video deleted.');
    await loadSection(section);
  };

  const navItems: {key: AdminSection; label: string; icon: typeof LayoutDashboard}[] = [
    {key: 'overview', label: '1. Dashboard Overview', icon: LayoutDashboard},
    {key: 'videos', label: '2. Video Management', icon: Film},
    {key: 'multipart', label: '3. Multi-Part Unlocks', icon: Layers},
    {key: 'upload', label: '4. Upload Video', icon: Upload},
    {key: 'categories', label: '5. Categories', icon: FolderOpen},
    {key: 'users', label: '6. User Management', icon: Users},
    {key: 'comments', label: '7. Comments', icon: MessageSquare},
    {key: 'analytics', label: '8. Analytics', icon: BarChart3},
    {key: 'ads', label: '9. Adsterra Ads', icon: Megaphone},
    {key: 'slider', label: '10. Homepage Slider', icon: Sliders},
    {key: 'banners', label: '11. Banners', icon: ImageIcon},
    {key: 'premium', label: '12. Premium Access', icon: Crown},
    {key: 'reports', label: '13. Reports & DMCA', icon: Flag},
    {key: 'settings', label: '14. Website Settings', icon: Settings},
    {key: 'security', label: '15. Admin Security', icon: Shield},
  ];

  const maxChartViews = Math.max(1, ...(dashboard?.chartDays || []).map((d: any) => d.views));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white">POM POM GROUP Admin Dashboard</h1>
          <p className="mt-1 text-xs text-[#9E9EA7]">
            Real-time management for videos, categories, users, Adsterra units, reports, and security logs.
          </p>
        </div>
        <SuperAdminBadge role={user.role} />
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* 15-Item Admin Navigation */}
        <aside className="lg:col-span-3 rounded-2xl border border-white/[0.08] bg-[#0D0D10] p-2.5 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setSection(item.key);
                  setMsg('');
                  setErr('');
                }}
                className={`shrink-0 min-h-[40px] flex items-center gap-2.5 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#ed003b] text-white' : 'text-[#A8A8B3] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onLogout}
            className="shrink-0 min-h-[40px] flex items-center gap-2.5 rounded-lg px-3 text-xs font-medium text-[#ff8aa8] hover:bg-[#ed003b]/15 cursor-pointer whitespace-nowrap mt-1"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>16. Logout</span>
          </button>
        </aside>

        {/* Active Admin Section */}
        <div className="lg:col-span-9 space-y-5 min-w-0">
          {msg && (
            <div className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-2.5 text-xs text-[#E5C158]">
              {msg}
            </div>
          )}
          {err && (
            <div className="rounded-xl border border-[#ed003b]/40 bg-[#ed003b]/10 px-4 py-2.5 text-xs text-[#ff8aa8]">
              {err}
            </div>
          )}

          {section === 'overview' && dashboard && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {[
                  ['Registered Users', dashboard.stats.registeredUsers],
                  ['Active Guests', dashboard.stats.guestUsers],
                  ['Total Videos', dashboard.stats.totalVideos],
                  ['Published', dashboard.stats.publishedVideos],
                  ['Premium Videos', dashboard.stats.premiumVideos],
                  ['Total Views', dashboard.stats.totalViews],
                  ['Views Today', dashboard.stats.viewsToday],
                  ['Total Likes', dashboard.stats.totalLikes],
                  ['Total Comments', dashboard.stats.totalComments],
                  ['Pending Reports', dashboard.stats.pendingReports],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-xl border border-white/[0.08] bg-[#141418] p-4">
                    <div className="text-[11px] text-[#9E9EA7]">{label}</div>
                    <div className="mt-1.5 font-mono-num text-xl font-bold text-white">{val}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5">
                <h3 className="text-sm font-semibold text-white mb-4">Genuine Views — Last 7 Days</h3>
                <div className="grid grid-cols-7 gap-2 items-end h-36">
                  {dashboard.chartDays.map((d: any) => (
                    <div key={d.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="font-mono-num text-[10px] text-[#9E9EA7]">{d.views}</span>
                      <div
                        style={{height: `${Math.max(8, Math.round((d.views / maxChartViews) * 100))}%`}}
                        className="w-full max-w-[36px] rounded-t-md bg-gradient-to-t from-[#ed003b] to-[#ff1680]"
                      />
                      <span className="text-[10px] text-[#9E9EA7]">{d.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'videos' && (
            <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#141418]">
              {videos.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#9E9EA7]">No videos yet. Use Upload Video to publish your first stream.</p>
              ) : (
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-white/[0.08] text-[#9E9EA7]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Title</th>
                      <th className="px-4 py-3 font-medium">Access</th>
                      <th className="px-4 py-3 font-medium text-right">Views / Likes</th>
                      <th className="px-4 py-3 font-medium">Flags</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {videos.map((v) => (
                      <tr key={v.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-white">{v.title}</div>
                          <div className="text-[#9E9EA7]">{v.category} · {v.duration} · {formatDate(v.publishedAt)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={v.accessType || 'FREE'}
                            onChange={(e) => patchVideo(v.id, {accessType: e.target.value})}
                            className="rounded border border-white/15 bg-[#0D0D10] px-2 py-1 text-[11px] text-white"
                          >
                            <option value="FREE">Free</option>
                            <option value="MEMBERSHIP">Member Only</option>
                            <option value="PREMIUM">Premium</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-[#D6D6DC]">
                          {v.views} / {v.likesCount || 0}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button type="button" onClick={() => patchVideo(v.id, {isHD: !v.isHD})} className={`rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${v.isHD ? 'bg-[#ed003b] text-white' : 'border border-white/15 text-[#7D7D87]'}`}>HD</button>
                            <button type="button" onClick={() => patchVideo(v.id, {isFeatured: !v.isFeatured})} className={`rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${v.isFeatured ? 'bg-[#D4AF37] text-[#050505]' : 'border border-white/15 text-[#7D7D87]'}`}>Featured</button>
                            <button type="button" onClick={() => patchVideo(v.id, {status: v.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED'})} className={`rounded px-2 py-0.5 text-[10px] cursor-pointer ${v.status === 'PUBLISHED' ? 'text-[#E5C158] border border-[#D4AF37]/40' : 'text-[#9E9EA7] border border-white/15'}`}>{v.status}</button>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => deleteVideo(v.id)} className="p-1.5 text-[#9E9EA7] hover:text-[#ed003b] cursor-pointer" aria-label="Delete video">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {section === 'multipart' && <MultiPartAdminManager />}

          {section === 'upload' && (
            <form onSubmit={publishVideo} className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 space-y-4">
              <h3 className="text-base font-semibold text-white">Upload Video or Add Authorized URL</h3>
              <input required value={vTitle} onChange={(e) => setVTitle(e.target.value)} placeholder="Video title" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
              <textarea rows={3} value={vDesc} onChange={(e) => setVDesc(e.target.value)} placeholder="Description" className="w-full rounded-lg border border-white/10 bg-[#0D0D10] p-3 text-sm text-white" />
              <div className="grid sm:grid-cols-3 gap-3">
                <input list="cat-list" value={vCategory} onChange={(e) => setVCategory(e.target.value)} placeholder="Category" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
                <datalist id="cat-list">
                  {categories.map((c) => <option key={c.id} value={c.name} />)}
                </datalist>
                <input value={vDuration} onChange={(e) => setVDuration(e.target.value)} placeholder="Duration (e.g. 12:40)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 font-mono-num text-sm text-white" />
                <select value={vAccessType} onChange={(e) => setVAccessType(e.target.value as any)} className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white">
                  <option value="FREE">Free Access</option>
                  <option value="MEMBERSHIP">Registered Members</option>
                  <option value="PREMIUM">Premium Access</option>
                </select>
              </div>
              <input value={vTags} onChange={(e) => setVTags(e.target.value)} placeholder="Tags (comma-separated)" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
              <input required type="url" value={vUrl} onChange={(e) => { setVUrl(e.target.value); setVSourceType('URL'); }} placeholder="Authorized Video URL (https:// MP4/WebM or YouTube) or upload below" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-xs text-[#C4C4CC] cursor-pointer hover:border-[#ed003b]">
                  <Upload className="h-4 w-4 text-[#ff1680]" />
                  <span>{uploading ? 'Uploading...' : 'Upload MP4/WebM (max 25 MB)'}</span>
                  <input type="file" accept="video/mp4,video/webm,video/ogg" className="hidden" onChange={handleVideoFileUpload} />
                </label>
                <label className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-xs text-[#C4C4CC] cursor-pointer hover:border-[#D4AF37]">
                  <ImageIcon className="h-4 w-4 text-[#E5C158]" />
                  <span>{vThumb ? 'Thumbnail uploaded' : 'Upload Thumbnail (PNG/JPG/WebP)'}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handleThumbUpload(e, setVThumb)} />
                </label>
              </div>

              <div className="flex flex-wrap gap-5 text-xs text-[#C4C4CC]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={vIsHD} onChange={(e) => setVIsHD(e.target.checked)} className="h-4 w-4 accent-[#ed003b]" />
                  <span>Mark HD</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={vIsPremium} onChange={(e) => setVIsPremium(e.target.checked)} className="h-4 w-4 accent-[#D4AF37]" />
                  <span>Mark Premium</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={vIsFeatured} onChange={(e) => setVIsFeatured(e.target.checked)} className="h-4 w-4 accent-[#ff1680]" />
                  <span>Feature on Homepage Slider</span>
                </label>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#0D0D10] p-3 text-xs text-[#C4C4CC] cursor-pointer">
                <input type="checkbox" required checked={vConsent} onChange={(e) => setVConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#ed003b]" />
                <span>I confirm this video is authorized, legally compliant, strictly features consenting adults (18+), and holds verified ownership rights.</span>
              </label>

              <button type="submit" disabled={uploading} className="min-h-[46px] rounded-xl bg-[#ed003b] px-6 text-sm font-semibold text-white hover:bg-[#c90032] cursor-pointer">
                Publish Video
              </button>
            </form>
          )}

          {section === 'categories' && (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/api/admin/categories', {
                    method: 'POST',
                    body: JSON.stringify({name: catName, description: catDesc}),
                  });
                  setCatName('');
                  setCatDesc('');
                  setMsg('Category created.');
                  loadSection('categories');
                }}
                className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 flex flex-col sm:flex-row gap-3"
              >
                <input required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Category name" className="flex-1 min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
                <input value={catDesc} onChange={(e) => setCatDesc(e.target.value)} placeholder="Short description (optional)" className="flex-1 min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
                <button type="submit" className="min-h-[42px] rounded-lg bg-[#ed003b] px-5 text-sm font-semibold text-white cursor-pointer">Add Category</button>
              </form>
              <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
                {categories.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#9E9EA7]">No categories created yet.</p>
                ) : (
                  categories.map((c) => (
                    <div key={c.id} className="px-5 py-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-white">{c.name}</div>
                        <div className="text-xs text-[#9E9EA7]">{c.description || c.slug}</div>
                      </div>
                      <button type="button" onClick={async () => { await apiRequest(`/api/admin/categories/${c.id}`, {method: 'DELETE'}); loadSection('categories'); }} className="p-2 text-[#9E9EA7] hover:text-[#ed003b] cursor-pointer" aria-label="Delete category">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'users' && <AdminUsersTab currencySymbol={currencySymbol} currentUserRole={user.role} />}

          {section === 'comments' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
              {comments.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#9E9EA7]">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#9E9EA7]">
                        <span className="text-white font-medium">{c.authorName}</span> · {c.videoTitle || c.postTitle} · {formatDateTime(c.createdAt)}
                      </div>
                      <p className="text-sm text-[#E5E5EA] mt-1">{c.content}</p>
                    </div>
                    <button type="button" onClick={async () => { await apiRequest(`/api/stream/comments/${c.id}`, {method: 'DELETE'}); loadSection('comments'); }} className="p-1.5 text-[#9E9EA7] hover:text-[#ed003b] cursor-pointer" aria-label="Delete comment">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'analytics' && analytics && (
            <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#141418]">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-white/[0.08] text-[#9E9EA7]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Top Video</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium text-right">Views</th>
                    <th className="px-4 py-3 font-medium text-right">Likes</th>
                    <th className="px-4 py-3 font-medium text-right">Comments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {(analytics.topVideos || []).map((v: any) => (
                    <tr key={v.id}>
                      <td className="px-4 py-3 font-medium text-white">{v.title}</td>
                      <td className="px-4 py-3 text-[#9E9EA7]">{v.category}</td>
                      <td className="px-4 py-3 text-right font-mono-num text-[#E5C158]">{v.views}</td>
                      <td className="px-4 py-3 text-right font-mono-num text-white">{v.likesCount}</td>
                      <td className="px-4 py-3 text-right font-mono-num text-[#9E9EA7]">{v.commentsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section === 'ads' && <AdsterraManager />}

          {section === 'slider' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
              {videos.map((v) => (
                <div key={v.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="text-sm font-medium text-white truncate">{v.title}</div>
                  <button type="button" onClick={() => patchVideo(v.id, {isFeatured: !v.isFeatured})} className={`min-h-[36px] rounded-lg px-4 text-xs font-semibold cursor-pointer ${v.isFeatured ? 'bg-[#D4AF37] text-[#050505]' : 'border border-white/15 text-[#9E9EA7]'}`}>
                    {v.isFeatured ? 'In Slider' : 'Add to Slider'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {section === 'banners' && (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/api/admin/banners', {
                    method: 'POST',
                    body: JSON.stringify({title: bnrTitle, subtitle: bnrSub, ctaLabel: bnrCta, ctaUrl: bnrUrl, imageUrl: bnrImg, placement: 'PROMO'}),
                  });
                  setBnrTitle('');
                  setBnrSub('');
                  setBnrUrl('');
                  setBnrImg('');
                  setMsg('Banner published.');
                  loadSection('banners');
                }}
                className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 space-y-3"
              >
                <input required value={bnrTitle} onChange={(e) => setBnrTitle(e.target.value)} placeholder="Banner headline" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
                <input value={bnrSub} onChange={(e) => setBnrSub(e.target.value)} placeholder="Subtitle" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
                <div className="grid sm:grid-cols-2 gap-3">
                  <input value={bnrCta} onChange={(e) => setBnrCta(e.target.value)} placeholder="Button label" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
                  <input type="url" value={bnrUrl} onChange={(e) => setBnrUrl(e.target.value)} placeholder="Target URL (https://...)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
                </div>
                <label className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-xs text-[#C4C4CC] cursor-pointer">
                  <ImageIcon className="h-4 w-4 text-[#E5C158]" />
                  <span>{bnrImg ? 'Banner image uploaded' : 'Upload background image (optional)'}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handleThumbUpload(e, setBnrImg)} />
                </label>
                <button type="submit" className="min-h-[42px] rounded-lg bg-[#ed003b] px-5 text-sm font-semibold text-white cursor-pointer">Add Promotional Banner</button>
              </form>
              <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
                {banners.map((b) => (
                  <div key={b.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">{b.title}</div>
                      <div className="text-xs text-[#9E9EA7]">{b.subtitle}</div>
                    </div>
                    <button type="button" onClick={async () => { await apiRequest(`/api/admin/banners/${b.id}`, {method: 'DELETE'}); loadSection('banners'); }} className="p-2 text-[#9E9EA7] hover:text-[#ed003b] cursor-pointer" aria-label="Delete banner">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'premium' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
              {premiumUsers.filter((u) => !u.isGuest).length === 0 ? (
                <p className="p-8 text-center text-sm text-[#9E9EA7]">No registered members yet.</p>
              ) : (
                premiumUsers.filter((u) => !u.isGuest).map((u) => (
                  <div key={u.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">{u.name}</div>
                      <div className="text-xs text-[#9E9EA7] font-mono-num">{u.userCode} · Tier: {u.membershipTier}</div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={async () => { await apiRequest(`/api/admin/users/${u.id}/membership`, {method: 'POST', body: JSON.stringify({membershipTier: 'PREMIUM', days: 30})}); setMsg(`Granted 30-day Premium to ${u.name}.`); loadSection('premium'); }} className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#050505] cursor-pointer">Grant 30d Premium</button>
                      {u.membershipTier === 'PREMIUM' && (
                        <button type="button" onClick={async () => { await apiRequest(`/api/admin/users/${u.id}/membership`, {method: 'POST', body: JSON.stringify({membershipTier: 'FREE'})}); loadSection('premium'); }} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#9E9EA7] cursor-pointer">Revoke</button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'reports' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
              {reports.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#9E9EA7]">Moderation queue is clear.</p>
              ) : (
                reports.map((r) => (
                  <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {r.reportKind} · {r.targetType} ({r.targetId})
                      </div>
                      <div className="text-xs text-[#9E9EA7] mt-0.5">
                        {r.reason} · By {r.reporterName} · <span className={statusColorClass(r.status)}>{r.status}</span>
                      </div>
                    </div>
                    {(r.status === 'OPEN' || r.status === 'REVIEWING') && (
                      <div className="flex flex-wrap gap-2">
                        {r.targetType === 'VIDEO' && (
                          <button type="button" onClick={async () => { await apiRequest(`/api/admin/reports/${r.id}/moderate`, {method: 'POST', body: JSON.stringify({status: 'REMOVED', removeTarget: true})}); loadSection('reports'); }} className="rounded-lg bg-[#ed003b] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">Takedown Video</button>
                        )}
                        <button type="button" onClick={async () => { await apiRequest(`/api/admin/reports/${r.id}/moderate`, {method: 'POST', body: JSON.stringify({status: 'RESOLVED'})}); loadSection('reports'); }} className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#050505] cursor-pointer">Resolve</button>
                        <button type="button" onClick={async () => { await apiRequest(`/api/admin/reports/${r.id}/moderate`, {method: 'POST', body: JSON.stringify({status: 'DISMISSED'})}); loadSection('reports'); }} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#9E9EA7] cursor-pointer">Dismiss</button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'settings' && settings && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await apiRequest<any>('/api/admin/stream/settings', {
                  method: 'PATCH',
                  body: JSON.stringify(settings),
                });
                setSettings(res.settings);
                if (onSettingsUpdated) onSettingsUpdated(res.settings);
                setMsg('Website settings saved.');
              }}
              className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 space-y-4"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <input value={settings.appName || ''} onChange={(e) => setSettings({...settings, appName: e.target.value})} placeholder="Site Name" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
                <input value={settings.dmcaContactEmail || ''} onChange={(e) => setSettings({...settings, dmcaContactEmail: e.target.value})} placeholder="DMCA / Legal Email" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
              </div>
              <input value={settings.announcementsBanner || ''} onChange={(e) => setSettings({...settings, announcementsBanner: e.target.value})} placeholder="Top site announcement banner (optional)" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0D0D10] px-3 text-sm text-white" />
              <textarea rows={3} value={settings.aboutText || ''} onChange={(e) => setSettings({...settings, aboutText: e.target.value})} placeholder="About Us content" className="w-full rounded-lg border border-white/10 bg-[#0D0D10] p-3 text-sm text-white" />
              <textarea rows={3} value={settings.privacyPolicyText || ''} onChange={(e) => setSettings({...settings, privacyPolicyText: e.target.value})} placeholder="Privacy Policy" className="w-full rounded-lg border border-white/10 bg-[#0D0D10] p-3 text-sm text-white" />
              <div className="flex flex-wrap gap-5 text-xs text-[#C4C4CC]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(settings.guestBrowsingEnabled)} onChange={(e) => setSettings({...settings, guestBrowsingEnabled: e.target.checked})} className="h-4 w-4 accent-[#ed003b]" />
                  <span>Automatic Guest Accounts</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(settings.ageGateEnabled)} onChange={(e) => setSettings({...settings, ageGateEnabled: e.target.checked})} className="h-4 w-4 accent-[#ed003b]" />
                  <span>18+ Entry Confirmation</span>
                </label>
              </div>
              <button type="submit" className="min-h-[44px] rounded-xl bg-[#ed003b] px-6 text-sm font-semibold text-white cursor-pointer">Save Settings</button>
            </form>
          )}

          {section === 'security' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#141418] p-5 space-y-2 text-xs text-[#C4C4CC]">
                <div className="text-sm font-semibold text-[#E5C158]">Owner Security Policy</div>
                <p>Authorized owner phone <span className="font-mono-num text-white">01727936180</span> requires secure OTP verification before privileges are assigned. No public admin signup exists, and only the owner can promote/demote administrators.</p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
                {admins.map((a) => (
                  <div key={a.id} className="px-5 py-3 flex flex-wrap justify-between gap-2 text-xs">
                    <span className="text-white font-medium">{a.name} ({a.phone})</span>
                    <SuperAdminBadge role={a.role} compact />
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#141418] divide-y divide-white/[0.06]">
                {logs.slice(0, 40).map((l) => (
                  <div key={l.id} className="px-5 py-3 flex flex-wrap justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono-num text-[#ff1680] font-medium">{l.action}</span> · <span className="text-[#D6D6DC]">{l.details}</span>
                    </div>
                    <span className="text-[#9E9EA7]">{formatDateTime(l.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
