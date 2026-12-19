import React, {useEffect, useState} from 'react';
import {Flag, Heart, MessageSquare, Send} from 'lucide-react';
import {apiRequest} from '../lib/api';
import {formatDateTime, safeHref} from '../lib/format';
import {SuperAdminBadge} from './SuperAdminBadge';

export const PostsView: React.FC = () => {
  const [posts, setPosts] = useState<any[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'POST' | 'ANNOUNCEMENT'>('ALL');
  const [loading, setLoading] = useState(true);
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, any[]>>({});
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [reportTarget, setReportTarget] = useState<any>(null);
  const [reportReason, setReportReason] = useState('');
  const [notice, setNotice] = useState('');

  const load = async (typeFilter: string) => {
    setLoading(true);
    try {
      const qs = typeFilter === 'ALL' ? '' : `?type=${encodeURIComponent(typeFilter)}`;
      const res = await apiRequest<any>(`/api/posts${qs}`);
      setPosts(res.posts || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(filter);
  }, [filter]);

  const toggleLike = async (postId: string) => {
    const res = await apiRequest<any>(`/api/posts/${postId}/like`, {method: 'POST'});
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? {...p, likesCount: res.likesCount, likedByMe: res.likedByMe} : p
      )
    );
  };

  const toggleComments = async (postId: string) => {
    if (expandedPostId === postId) {
      setExpandedPostId(null);
      return;
    }
    setExpandedPostId(postId);
    const res = await apiRequest<any>(`/api/posts/${postId}/comments`);
    setCommentsByPost((prev) => ({...prev, [postId]: res.comments || []}));
  };

  const submitComment = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    const text = (commentDraft[postId] || '').trim();
    if (!text) return;
    const res = await apiRequest<any>(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({content: text}),
    });
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: [...(prev[postId] || []), res.comment],
    }));
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? {...p, commentsCount: res.commentsCount} : p))
    );
    setCommentDraft((prev) => ({...prev, [postId]: ''}));
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !reportReason.trim()) return;
    await apiRequest('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: 'POST',
        targetId: reportTarget.id,
        reason: reportReason,
      }),
    });
    setReportTarget(null);
    setReportReason('');
    setNotice('Content reported to moderation team.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F2EC]">Community Feed</h1>
          <p className="mt-1 text-sm text-[#9E9B94]">
            Official announcements, updates, and member discussions.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0F0F13] p-1 self-start">
          {(['ALL', 'ANNOUNCEMENT', 'POST'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filter === t ? 'bg-[#DC2626] text-white' : 'text-[#A3A09A] hover:text-[#F5F2EC]'
              }`}
            >
              {t === 'ALL' ? 'All' : t === 'ANNOUNCEMENT' ? 'Announcements' : 'Posts'}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-sm text-[#E5C158]">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((n) => (
            <div key={n} className="h-48 rounded-2xl bg-[#15151B]" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-10 text-center text-sm text-[#9E9B94]">
          No posts or announcements published yet.
        </div>
      ) : (
        <div className="space-y-5 max-w-3xl">
          {posts.map((post) => {
            const img = safeHref(post.imageUrl);
            const isExpanded = expandedPostId === post.id;
            const comments = commentsByPost[post.id] || [];
            return (
              <article
                key={post.id}
                className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9E9B94]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#F5F2EC]">{post.authorName}</span>
                    {post.authorRole !== 'USER' && (
                      <SuperAdminBadge role={post.authorRole} compact />
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{post.type === 'ANNOUNCEMENT' ? 'Announcement' : 'Post'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateTime(post.createdAt)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReportTarget(post);
                      setNotice('');
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#9E9B94] hover:text-[#EF4444] cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>Report</span>
                  </button>
                </div>

                <h2 className="mt-3 text-lg font-semibold text-[#F5F2EC]">{post.title}</h2>
                <p className="mt-2 text-sm text-[#D6D3CD] leading-relaxed whitespace-pre-wrap">
                  {post.content}
                </p>

                {img && (
                  <img
                    src={img}
                    alt={post.title}
                    referrerPolicy="no-referrer"
                    className="mt-4 w-full max-h-[420px] rounded-xl border border-white/[0.08] object-cover"
                  />
                )}

                <div className="mt-5 flex items-center gap-5 border-t border-white/[0.06] pt-3.5">
                  <button
                    type="button"
                    onClick={() => toggleLike(post.id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 text-xs font-medium cursor-pointer ${
                      post.likedByMe ? 'text-[#EF4444]' : 'text-[#A3A09A] hover:text-[#F5F2EC]'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${post.likedByMe ? 'fill-current' : ''}`} />
                    <span className="font-mono-num">{post.likesCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleComments(post.id)}
                    className="inline-flex min-h-[40px] items-center gap-2 text-xs font-medium text-[#A3A09A] hover:text-[#F5F2EC] cursor-pointer"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span className="font-mono-num">{post.commentsCount} comments</span>
                  </button>
                </div>

                {isExpanded && (
                  <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                    {comments.length === 0 ? (
                      <p className="text-xs text-[#9E9B94]">No comments yet. Start the discussion.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {comments.map((c) => (
                          <div key={c.id} className="rounded-xl bg-[#0F0F13] px-4 py-3">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-medium text-[#F5F2EC]">{c.authorName}</span>
                              {c.authorRole !== 'USER' && (
                                <SuperAdminBadge role={c.authorRole} compact />
                              )}
                              <span aria-hidden="true" className="text-[#9E9B94]">·</span>
                              <span className="text-[#9E9B94]">{formatDateTime(c.createdAt)}</span>
                            </div>
                            <p className="mt-1 text-sm text-[#D6D3CD]">{c.content}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={(e) => submitComment(e, post.id)} className="flex gap-2">
                      <input
                        type="text"
                        value={commentDraft[post.id] || ''}
                        onChange={(e) =>
                          setCommentDraft((prev) => ({...prev, [post.id]: e.target.value}))
                        }
                        placeholder="Write a comment..."
                        className="flex-1 min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC] focus:border-[#D4AF37]"
                      />
                      <button
                        type="submit"
                        className="min-h-[42px] inline-flex items-center justify-center rounded-lg bg-[#DC2626] px-4 text-white hover:bg-[#B91C1C] cursor-pointer"
                        aria-label="Send comment"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={submitReport} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#15151B] p-6 space-y-4">
            <h3 className="text-lg font-semibold text-[#F5F2EC]">Report Post</h3>
            <p className="text-xs text-[#9E9B94]">{reportTarget.title}</p>
            <input
              type="text"
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain the issue..."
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
