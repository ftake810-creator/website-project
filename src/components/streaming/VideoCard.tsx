import React from 'react';
import {Crown, Eye, Heart, Lock, MessageSquare, Play} from 'lucide-react';
import {ASSETS} from '../../lib/assets';
import {formatDate, safeHref} from '../../lib/format';

export interface PublicVideo {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  category: string;
  duration: string;
  isHD: boolean;
  isPremium: boolean;
  isFeatured?: boolean;
  accessType: 'FREE' | 'PREMIUM' | 'MEMBERSHIP';
  views: number;
  downloadsCount?: number;
  partsCount?: number;
  multiPartEnabled?: boolean;
  likesCount: number;
  commentsCount: number;
  publishedAt: string;
  unlocked: boolean;
  lockReason?: string | null;
  likedByMe?: boolean;
  favoritedByMe?: boolean;
}

interface VideoCardProps {
  video: PublicVideo;
  onSelect: (videoId: string) => void;
}

export const VideoCard: React.FC<VideoCardProps> = ({video, onSelect}) => {
  const thumb = safeHref(video.thumbnailUrl) || ASSETS.videoFallback;

  return (
    <button
      type="button"
      onClick={() => onSelect(video.id)}
      className="group w-full text-left overflow-hidden rounded-2xl bg-[#141418] border border-white/[0.06] hover:border-[#ed003b]/60 transition-all duration-200 cursor-pointer flex flex-col"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-[#0A0A0C]">
        <img
          src={thumb}
          alt={video.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

        {/* Center play hover indicator */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ed003b]/95 text-white shadow-lg">
            {video.unlocked || (video.partsCount || 0) > 0 ? (
              <Play className="h-5 w-5 fill-current ml-0.5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </span>
        </div>

        {/* Top markers */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[10px] font-semibold tracking-wide">
          <div className="flex items-center gap-1.5">
            {video.isPremium && (
              <span className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-1.5 py-0.5 text-[#050505]">
                <Crown className="h-3 w-3" />
                <span>PRO</span>
              </span>
            )}
            {video.isHD && (
              <span className="rounded bg-[#ed003b] px-1.5 py-0.5 text-white">HD</span>
            )}
            {(video.partsCount || 0) > 0 && (
              <span className="rounded bg-black/80 border border-[#ff1680]/50 px-1.5 py-0.5 text-[#ff8aa8] font-mono-num">
                {video.partsCount} Parts
              </span>
            )}
          </div>
          {!video.unlocked && (
            <span className="inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[#ff1680]">
              <Lock className="h-3 w-3" />
              <span>Locked</span>
            </span>
          )}
        </div>

        {/* Duration */}
        {video.duration && (
          <span className="absolute bottom-2 right-2.5 rounded bg-black/80 px-1.5 py-0.5 font-mono-num text-[11px] font-medium text-white">
            {video.duration}
          </span>
        )}
      </div>

      <div className="p-3.5 flex flex-col flex-1 gap-2">
        <h3 className="text-sm font-semibold text-[#F5F5F7] line-clamp-2 leading-snug group-hover:text-[#ff1680] transition-colors">
          {video.title}
        </h3>

        <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#9E9EA7]">
          <span className="inline-flex items-center gap-1 font-mono-num">
            <Eye className="h-3 w-3" />
            {video.views.toLocaleString()}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-mono-num">
            <Heart className="h-3 w-3" />
            {video.likesCount.toLocaleString()}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-mono-num">
            <MessageSquare className="h-3 w-3" />
            {video.commentsCount.toLocaleString()}
          </span>
        </div>
        <div className="text-[11px] text-[#7D7D87] flex items-center gap-1.5">
          <span className="truncate">{video.category}</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">{formatDate(video.publishedAt)}</span>
        </div>
      </div>
    </button>
  );
};
