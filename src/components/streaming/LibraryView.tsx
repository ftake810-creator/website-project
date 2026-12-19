import React, {useEffect, useState} from 'react';
import {Bookmark, Clock, Heart, MessageSquare, Trash2} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {formatDateTime} from '../../lib/format';
import {VideoCard} from './VideoCard';

interface LibraryViewProps {
  user: Record<string, any>;
  onSelectVideo: (videoId: string) => void;
  onOpenAuth: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({user, onSelectVideo, onOpenAuth}) => {
  const [tab, setTab] = useState<'history' | 'liked' | 'saved' | 'comments'>('history');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<any>('/api/me/library');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const deleteComment = async (id: string) => {
    await apiRequest(`/api/stream/comments/${id}`, {method: 'DELETE'});
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">My Library</h1>
          <p className="mt-1 text-sm text-[#9E9EA7]">
            Watch history, liked videos, saved favorites, and comment activity.
          </p>
        </div>

        {user?.isGuest && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[42px] rounded-xl bg-[#ed003b] px-4 text-xs font-semibold text-white hover:bg-[#c90032] cursor-pointer whitespace-nowrap self-start"
          >
            Save Guest Account
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/[0.08] bg-[#0D0D10] p-1 w-fit">
        {([
          ['history', 'History', Clock],
          ['liked', 'Liked', Heart],
          ['saved', 'Saved', Bookmark],
          ['comments', 'Comments', MessageSquare],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium cursor-pointer ${
              tab === key ? 'bg-[#ed003b] text-white' : 'text-[#9E9EA7] hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 rounded-2xl bg-[#141418] animate-pulse" />
      ) : tab === 'history' ? (
        (data?.watchHistory || []).length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-10 text-center text-sm text-[#9E9EA7]">
            Your watch history is empty. Start streaming to track videos here.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#141418]">
            {data.watchHistory.map((h: any) => (
              <button
                key={`${h.videoId}-${h.watchedAt}`}
                type="button"
                onClick={() => onSelectVideo(h.videoId)}
                className="w-full text-left px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">{h.title}</div>
                  <div className="text-xs text-[#9E9EA7]">Watched {formatDateTime(h.watchedAt)}</div>
                </div>
                {h.duration && (
                  <span className="font-mono-num text-xs text-[#9E9EA7] shrink-0">{h.duration}</span>
                )}
              </button>
            ))}
          </div>
        )
      ) : tab === 'liked' ? (
        (data?.likedVideos || []).length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-10 text-center text-sm text-[#9E9EA7]">
            You have not liked any videos yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {data.likedVideos.map((v: any) => (
              <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />
            ))}
          </div>
        )
      ) : tab === 'saved' ? (
        (data?.savedVideos || []).length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-10 text-center text-sm text-[#9E9EA7]">
            You have not saved any favorite videos yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {data.savedVideos.map((v: any) => (
              <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />
            ))}
          </div>
        )
      ) : (data?.comments || []).length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-10 text-center text-sm text-[#9E9EA7]">
          No comments posted yet.
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#141418]">
          {data.comments.map((c: any) => (
            <div key={c.id} className="px-5 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs text-[#9E9EA7]">
                  {c.videoTitle ? `On "${c.videoTitle}" · ` : ''}
                  {formatDateTime(c.createdAt)}
                </div>
                <p className="mt-1 text-sm text-[#F5F5F7]">{c.content}</p>
              </div>
              <button
                type="button"
                onClick={() => deleteComment(c.id)}
                aria-label="Delete comment"
                className="p-2 text-[#9E9EA7] hover:text-[#ed003b] cursor-pointer shrink-0"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
