import React, {useEffect, useState} from 'react';
import {Search} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {VideoCard, type PublicVideo} from './VideoCard';

interface BrowseVideosViewProps {
  section: 'all' | 'trending' | 'new' | 'most-viewed' | 'premium' | 'categories';
  initialCategory?: string;
  searchQuery?: string;
  onSelectVideo: (videoId: string) => void;
}

const TITLES: Record<string, {title: string; subtitle: string}> = {
  all: {title: 'All Videos', subtitle: 'Explore the complete published catalog.'},
  trending: {title: 'Trending Videos', subtitle: 'Ranked by recent playback, likes, and community engagement.'},
  new: {title: 'New Videos', subtitle: 'Most recently published HD and Premium releases.'},
  'most-viewed': {title: 'Most Viewed', subtitle: 'Top videos ordered by genuine verified playback counts.'},
  premium: {title: 'Premium Videos', subtitle: 'Exclusive member and Premium-tier video releases.'},
  categories: {title: 'Categories', subtitle: 'Browse videos organized by verified genre and tag.'},
};

export const BrowseVideosView: React.FC<BrowseVideosViewProps> = ({
  section,
  initialCategory = 'All',
  searchQuery = '',
  onSelectVideo,
}) => {
  const [videos, setVideos] = useState<PublicVideo[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [activeCategory, setActiveCategory] = useState(initialCategory || 'All');
  const [localQuery, setLocalQuery] = useState(searchQuery);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveCategory(initialCategory || 'All');
  }, [initialCategory]);

  useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    apiRequest<any>('/api/stream/categories').then((r) => setCategories(r.categories || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('section', section === 'categories' ? 'all' : section);
    if (activeCategory && activeCategory !== 'All') params.set('category', activeCategory);
    if (localQuery.trim()) params.set('q', localQuery.trim());

    apiRequest<any>(`/api/stream/videos?${params.toString()}`)
      .then((res) => setVideos(res.videos || []))
      .finally(() => setLoading(false));
  }, [section, activeCategory, localQuery]);

  const meta = TITLES[section] || TITLES.all;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">{meta.title}</h1>
          <p className="mt-1 text-sm text-[#9E9EA7]">{meta.subtitle}</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9EA7]" />
          <input
            type="text"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Filter videos..."
            className="w-full min-h-[42px] rounded-xl border border-white/[0.08] bg-[#141418] pl-10 pr-4 text-sm text-white placeholder:text-[#7D7D87] focus:border-[#ed003b]"
          />
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveCategory('All')}
          className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium cursor-pointer transition-colors ${
            activeCategory === 'All'
              ? 'bg-[#ed003b] text-white'
              : 'border border-white/[0.08] bg-[#141418] text-[#C4C4CC] hover:border-[#ff1680]'
          }`}
        >
          All
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategory(cat.name)}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium cursor-pointer transition-colors ${
              activeCategory.toLowerCase() === cat.name.toLowerCase()
                ? 'bg-[#ed003b] text-white'
                : 'border border-white/[0.08] bg-[#141418] text-[#C4C4CC] hover:border-[#ff1680]'
            }`}
          >
            {cat.name} <span className="font-mono-num opacity-75">{cat.videoCount}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="h-60 rounded-2xl bg-[#141418]" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-12 text-center text-sm text-[#9E9EA7]">
          No published videos match this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {videos.map((v) => (
            <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />
          ))}
        </div>
      )}
    </div>
  );
};
