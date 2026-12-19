import React, {useEffect, useState} from 'react';
import {ArrowRight, ChevronLeft, ChevronRight, Crown, Flame, Play, Sparkles, TrendingUp} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {ASSETS} from '../../lib/assets';
import {safeHref} from '../../lib/format';
import {AdSlot, type AdUnit} from './AdSlot';
import {VideoCard, type PublicVideo} from './VideoCard';

interface HomeViewProps {
  onSelectVideo: (videoId: string) => void;
  onNavigate: (tab: string, category?: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({onSelectVideo, onNavigate}) => {
  const [data, setData] = useState<{
    featured: PublicVideo[];
    trending: PublicVideo[];
    latest: PublicVideo[];
    mostViewed: PublicVideo[];
    premium: PublicVideo[];
    categories: any[];
    banners: any[];
    ads: AdUnit[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    apiRequest<any>('/api/stream/home')
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!data?.featured?.length || data.featured.length < 2) return;
    const t = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % data.featured.length);
    }, 6500);
    return () => clearInterval(t);
  }, [data?.featured?.length]);

  if (loading) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="h-[320px] sm:h-[400px] rounded-2xl bg-[#141418]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-60 rounded-2xl bg-[#141418]" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#141418] p-8 text-center text-sm text-[#9E9EA7]">
        Unable to load streaming catalog right now. Please refresh.
      </div>
    );
  }

  const featured = data.featured[slideIdx] || data.featured[0];
  const promoBanner = data.banners.find((b) => b.placement === 'PROMO');
  const hasVideos = data.latest.length > 0;

  return (
    <div className="space-y-10">
      {/* Top Adsterra Banner Slot */}
      <AdSlot ads={data.ads} placement="HOME_TOP" />

      {/* Featured Video Slider */}
      {featured ? (
        <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E0E11] min-h-[320px] sm:min-h-[420px] flex items-end">
          <img
            src={safeHref(featured.thumbnailUrl) || ASSETS.heroLounge}
            alt={featured.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-70 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#050505]/90 via-[#050505]/35 to-transparent" />

          <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#E5E5EA]">
                {featured.isPremium && (
                  <span className="inline-flex items-center gap-1 text-[#E5C158] font-semibold">
                    <Crown className="h-3.5 w-3.5" /> Premium
                  </span>
                )}
                <span>{featured.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{featured.views.toLocaleString()} views</span>
                {featured.duration && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{featured.duration}</span>
                  </>
                )}
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold text-white leading-tight text-balance">
                {featured.title}
              </h1>
              {featured.description && (
                <p className="text-sm sm:text-base text-[#C4C4CC] line-clamp-2 max-w-xl">
                  {featured.description}
                </p>
              )}
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onSelectVideo(featured.id)}
                  className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#ed003b] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#c90032] transition-colors cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Watch Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('trending')}
                  className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-white/20 bg-black/50 backdrop-blur-sm px-5 py-2.5 text-sm font-medium text-white hover:border-[#ff1680] transition-colors cursor-pointer"
                >
                  <span>Browse Trending</span>
                </button>
              </div>
            </div>

            {data.featured.length > 1 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setSlideIdx((prev) => (prev - 1 + data.featured.length) % data.featured.length)
                  }
                  aria-label="Previous featured video"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full border border-white/20 bg-black/60 text-white hover:border-[#ed003b] cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="font-mono-num text-xs text-white/80 px-1">
                  {slideIdx + 1}/{data.featured.length}
                </span>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % data.featured.length)}
                  aria-label="Next featured video"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full border border-white/20 bg-black/60 text-white hover:border-[#ed003b] cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E0E11] p-8 sm:p-12">
          <img
            src={ASSETS.heroLounge}
            alt="POM POM GROUP"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/75 to-transparent" />
          <div className="relative z-10 max-w-xl space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.08em] text-[#E5C158] text-balance">
              POM POM GROUP
            </h1>
            <p className="text-sm sm:text-base text-[#C4C4CC] leading-relaxed">
              Your premium 18+ video catalog is ready. Sign in as the authorized owner to upload verified videos, create categories, configure featured sliders, and manage Adsterra placements.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('categories')}
                className="min-h-[44px] rounded-xl bg-[#ed003b] px-5 text-sm font-semibold text-white hover:bg-[#c90032] cursor-pointer"
              >
                Explore Categories
              </button>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="min-h-[44px] rounded-xl border border-white/20 px-5 text-sm font-medium text-white hover:border-[#ff1680] cursor-pointer"
              >
                Platform Guidelines
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Categories Quick Strip */}
      {data.categories.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Categories</h2>
            <button
              type="button"
              onClick={() => onNavigate('categories')}
              className="text-xs font-medium text-[#ff1680] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {data.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigate('categories', cat.name)}
                className="shrink-0 min-h-[42px] rounded-xl border border-white/[0.08] bg-[#141418] px-4 text-xs font-medium text-[#F5F5F7] hover:border-[#ed003b] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {cat.name}{' '}
                <span className="font-mono-num text-[#9E9EA7] ml-1">{cat.videoCount}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Trending Videos */}
      {hasVideos && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-semibold text-white flex items-center gap-2">
              <Flame className="h-5 w-5 text-[#ed003b]" />
              <span>Trending Videos</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('trending')}
              className="text-xs font-medium text-[#ff1680] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>See all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {data.trending.slice(0, 8).map((v) => (
              <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />
            ))}
          </div>
        </section>
      )}

      {/* Between Sections Adsterra Placement */}
      <AdSlot ads={data.ads} placement="BETWEEN_SECTIONS" />

      {/* Promotional Banner */}
      {promoBanner && (
        <section className="relative overflow-hidden rounded-2xl border border-[#ed003b]/30 bg-gradient-to-r from-[#ed003b]/20 via-[#141418] to-[#ff1680]/20 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {safeHref(promoBanner.imageUrl) && (
            <img
              src={safeHref(promoBanner.imageUrl)!}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-20"
            />
          )}
          <div className="relative z-10">
            <h3 className="text-xl font-bold text-white">{promoBanner.title}</h3>
            {promoBanner.subtitle && (
              <p className="mt-1 text-sm text-[#D6D6DC] max-w-xl">{promoBanner.subtitle}</p>
            )}
          </div>
          {safeHref(promoBanner.ctaUrl) && (
            <a
              href={safeHref(promoBanner.ctaUrl)!}
              target="_blank"
              rel="noopener noreferrer"
              className="relative z-10 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#ed003b] px-5 text-sm font-semibold text-white hover:bg-[#c90032] whitespace-nowrap shrink-0"
            >
              {promoBanner.ctaLabel || 'Explore Now'}
            </a>
          )}
        </section>
      )}

      {/* Latest Videos */}
      {hasVideos && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-semibold text-white flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#ff1680]" />
              <span>Latest Videos</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('new')}
              className="text-xs font-medium text-[#ff1680] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>See all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {data.latest.slice(0, 8).map((v) => (
              <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />
            ))}
          </div>
        </section>
      )}

      {/* Most Viewed */}
      {data.mostViewed.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-semibold text-white flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#ed003b]" />
              <span>Most Viewed</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('most-viewed')}
              className="text-xs font-medium text-[#ff1680] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>See all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {data.mostViewed.slice(0, 4).map((v) => (
              <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />
            ))}
          </div>
        </section>
      )}

      {/* Premium Videos */}
      {data.premium.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-semibold text-white flex items-center gap-2">
              <Crown className="h-5 w-5 text-[#E5C158]" />
              <span>Premium Videos</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('premium')}
              className="text-xs font-medium text-[#E5C158] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>See all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {data.premium.slice(0, 4).map((v) => (
              <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />
            ))}
          </div>
        </section>
      )}

      {/* Footer Adsterra Placement */}
      <AdSlot ads={data.ads} placement="FOOTER" />
    </div>
  );
};
