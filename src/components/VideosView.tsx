import React, {useEffect, useState} from 'react';
import {ExternalLink, Flag, Play, X} from 'lucide-react';
import {apiRequest} from '../lib/api';
import {ASSETS} from '../lib/assets';
import {formatDate, getVideoEmbed, safeHref} from '../lib/format';

export const VideosView: React.FC = () => {
  const [videos, setVideos] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [activeVideo, setActiveVideo] = useState<any>(null);
  const [reportTarget, setReportTarget] = useState<any>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportMessage, setReportMessage] = useState('');

  const load = async (cat: string) => {
    setLoading(true);
    try {
      const qs = cat && cat !== 'All' ? `?category=${encodeURIComponent(cat)}` : '';
      const res = await apiRequest<any>(`/api/videos${qs}`);
      setVideos(res.videos || []);
      setCategories(res.categories || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(selectedCategory);
  }, [selectedCategory]);

  const openVideo = async (video: any) => {
    setActiveVideo(video);
    try {
      await apiRequest(`/api/videos/${video.id}/view`, {method: 'POST'});
      setVideos((prev) => prev.map((v) => (v.id === video.id ? {...v, views: v.views + 1} : v)));
    } catch {
      // ignore view count failure
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !reportReason.trim()) return;
    await apiRequest('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: 'VIDEO',
        targetId: reportTarget.id,
        reason: reportReason,
      }),
    });
    setReportTarget(null);
    setReportReason('');
    setReportMessage('Report submitted to administrators for review.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F2EC]">Video Library</h1>
          <p className="mt-1 text-sm text-[#9E9B94]">
            Watch published community videos organized by category.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['All', ...categories].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-white/[0.08] bg-[#15151B] text-[#A3A09A] hover:text-[#F5F2EC]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {reportMessage && (
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-sm text-[#E5C158]">
          {reportMessage}
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 rounded-2xl bg-[#15151B]" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-10 text-center text-sm text-[#9E9B94]">
          No published videos in this category yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {videos.map((video) => (
            <article
              key={video.id}
              className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15151B] flex flex-col"
            >
              <button
                type="button"
                onClick={() => openVideo(video)}
                className="relative aspect-video w-full overflow-hidden bg-[#08080A] cursor-pointer"
              >
                <img
                  src={safeHref(video.thumbnailUrl) || ASSETS.videoFallback}
                  alt={video.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#DC2626]/90 text-white shadow-lg group-hover:scale-105 transition-transform">
                    <Play className="h-5 w-5 fill-current ml-0.5" />
                  </span>
                </div>
                {video.duration && (
                  <span className="absolute bottom-2.5 right-3 font-mono-num text-xs text-[#F5F2EC]">
                    {video.duration}
                  </span>
                )}
              </button>
              <div className="p-4 flex flex-col flex-1">
                <div className="text-xs text-[#9E9B94]">
                  {video.category} · {formatDate(video.publishedAt)} · {video.views} views
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-[#F5F2EC] line-clamp-1">
                  {video.title}
                </h3>
                <p className="mt-1 text-sm text-[#A3A09A] line-clamp-2 flex-1">
                  {video.description}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                  <button
                    type="button"
                    onClick={() => openVideo(video)}
                    className="text-xs font-semibold text-[#E5C158] hover:underline cursor-pointer"
                  >
                    Watch now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportTarget(video);
                      setReportMessage('');
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#9E9B94] hover:text-[#EF4444] cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>Report</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Video Player Modal */}
      {activeVideo && (() => {
        const embed = getVideoEmbed(activeVideo.videoUrl);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm p-4">
            <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#0F0F13]">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08]">
                <div className="min-w-0 pr-4">
                  <h2 className="text-base font-semibold text-[#F5F2EC] truncate">{activeVideo.title}</h2>
                  <p className="text-xs text-[#9E9B94]">
                    {activeVideo.category} · {formatDate(activeVideo.publishedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveVideo(null)}
                  aria-label="Close video player"
                  className="p-2 text-[#9E9B94] hover:text-[#F5F2EC] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="aspect-video w-full bg-black flex items-center justify-center">
                {embed.kind === 'youtube' ? (
                  <iframe
                    src={embed.src}
                    title={activeVideo.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full"
                  />
                ) : embed.kind === 'video' ? (
                  <video src={embed.src} controls autoPlay className="h-full w-full" />
                ) : embed.src ? (
                  <div className="p-8 text-center">
                    <p className="text-sm text-[#D6D3CD] mb-4">
                      Open this video source in a dedicated tab to play.
                    </p>
                    <a
                      href={embed.src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-5 py-2.5 text-sm font-semibold text-white"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>Open Video Link</span>
                    </a>
                  </div>
                ) : (
                  <p className="text-sm text-[#9E9B94]">Video source unavailable.</p>
                )}
              </div>
              {activeVideo.description && (
                <p className="p-5 text-sm text-[#A3A09A] leading-relaxed">{activeVideo.description}</p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={submitReport} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#15151B] p-6 space-y-4">
            <h3 className="text-lg font-semibold text-[#F5F2EC]">Report Video</h3>
            <p className="text-xs text-[#9E9B94]">Reporting: {reportTarget.title}</p>
            <input
              type="text"
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason for reporting this video"
              className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs text-[#D6D3CD] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white cursor-pointer"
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
