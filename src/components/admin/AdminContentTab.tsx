import React, {useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, Trash2, Upload} from 'lucide-react';
import {apiRequest, uploadImageFile} from '../../lib/api';
import {formatDate, formatDateTime, formatMoney, safeHref, statusColorClass} from '../../lib/format';

export const AdminContentTab: React.FC<{currencySymbol: string}> = ({currencySymbol}) => {
  const [section, setSection] = useState<'tasks' | 'submissions' | 'videos' | 'posts'>('tasks');
  const [tasks, setTasks] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [videos, setVideos] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Task form
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tCategory, setTCategory] = useState('Community');
  const [tReward, setTReward] = useState('');
  const [tLink, setTLink] = useState('');
  const [tDeadline, setTDeadline] = useState('');
  const [tImage, setTImage] = useState('');

  // Video form
  const [vTitle, setVTitle] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vCategory, setVCategory] = useState('Exclusive');
  const [vUrl, setVUrl] = useState('');
  const [vThumb, setVThumb] = useState('');
  const [vDuration, setVDuration] = useState('');

  // Post form
  const [pTitle, setPTitle] = useState('');
  const [pContent, setPContent] = useState('');
  const [pType, setPType] = useState<'POST' | 'ANNOUNCEMENT'>('POST');
  const [pImage, setPImage] = useState('');

  const loadAll = async () => {
    const [tRes, sRes, vRes, pRes] = await Promise.all([
      apiRequest<any>('/api/admin/tasks'),
      apiRequest<any>('/api/admin/task-submissions'),
      apiRequest<any>('/api/admin/videos'),
      apiRequest<any>('/api/admin/posts'),
    ]);
    setTasks(tRes.tasks || []);
    setSubmissions(sRes.submissions || []);
    setVideos(vRes.videos || []);
    setPosts(pRes.posts || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const uploadTo = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      setter(url);
      setMsg('Image uploaded.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Upload failed.');
    }
  };

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/admin/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: tTitle,
          description: tDesc,
          category: tCategory,
          rewardAmount: Number(tReward),
          linkUrl: tLink,
          deadline: tDeadline,
          imageUrl: tImage,
        }),
      });
      setTTitle('');
      setTDesc('');
      setTReward('');
      setTLink('');
      setTDeadline('');
      setTImage('');
      setMsg('Task created and users notified.');
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not create task.');
    }
  };

  const deleteTask = async (id: string) => {
    await apiRequest(`/api/admin/tasks/${id}`, {method: 'DELETE'});
    setMsg('Task removed.');
    await loadAll();
  };

  const reviewSubmission = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/api/admin/task-submissions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({decision}),
      });
      setMsg(`Submission ${decision.toLowerCase()}.`);
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Review failed.');
    }
  };

  const createVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/admin/videos', {
        method: 'POST',
        body: JSON.stringify({
          title: vTitle,
          description: vDesc,
          category: vCategory,
          videoUrl: vUrl,
          thumbnailUrl: vThumb,
          duration: vDuration,
          status: 'PUBLISHED',
        }),
      });
      setVTitle('');
      setVDesc('');
      setVUrl('');
      setVThumb('');
      setVDuration('');
      setMsg('Video published and users notified.');
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not publish video.');
    }
  };

  const deleteVideo = async (id: string) => {
    await apiRequest(`/api/admin/videos/${id}`, {method: 'DELETE'});
    setMsg('Video deleted.');
    await loadAll();
  };

  const createPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/admin/posts', {
        method: 'POST',
        body: JSON.stringify({
          title: pTitle,
          content: pContent,
          type: pType,
          imageUrl: pImage,
        }),
      });
      setPTitle('');
      setPContent('');
      setPImage('');
      setMsg('Post published and users notified.');
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not publish post.');
    }
  };

  const deletePost = async (id: string) => {
    await apiRequest(`/api/admin/posts/${id}`, {method: 'DELETE'});
    setMsg('Post deleted.');
    await loadAll();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#0F0F13] p-1 w-fit">
        {([
          ['tasks', `Tasks (${tasks.length})`],
          ['submissions', `Proof Review (${submissions.filter((s) => s.status === 'PENDING').length})`],
          ['videos', `Videos (${videos.length})`],
          ['posts', `Posts (${posts.length})`],
        ] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setSection(k);
              setMsg('');
              setErr('');
            }}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
              section === k ? 'bg-[#DC2626] text-white' : 'text-[#A3A09A] hover:text-[#F5F2EC]'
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
        <div className="flex items-center gap-2 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-2.5 text-xs text-[#FCA5A5]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {section === 'tasks' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={createTask} className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#15151B] p-5 space-y-3 h-fit">
            <h3 className="text-base font-semibold text-[#F5F2EC]">Create New Task</h3>
            <input required value={tTitle} onChange={(e) => setTTitle(e.target.value)} placeholder="Task title" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            <textarea required rows={3} value={tDesc} onChange={(e) => setTDesc(e.target.value)} placeholder="Instructions & proof requirements" className="w-full rounded-lg border border-white/10 bg-[#0F0F13] p-3 text-sm text-[#F5F2EC]" />
            <div className="grid grid-cols-2 gap-3">
              <input required type="number" step="0.01" min="0.01" value={tReward} onChange={(e) => setTReward(e.target.value)} placeholder={`Reward (${currencySymbol})`} className="min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]" />
              <input value={tCategory} onChange={(e) => setTCategory(e.target.value)} placeholder="Category" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            </div>
            <input type="url" value={tLink} onChange={(e) => setTLink(e.target.value)} placeholder="External task URL (optional)" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            <input type="date" value={tDeadline} onChange={(e) => setTDeadline(e.target.value)} className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            <label className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-xs text-[#D6D3CD] cursor-pointer">
              <Upload className="h-4 w-4 text-[#E5C158]" />
              <span>{tImage ? 'Banner uploaded' : 'Upload task banner (optional)'}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => uploadTo(e, setTImage)} />
            </label>
            <button type="submit" className="w-full min-h-[44px] rounded-lg bg-[#DC2626] text-sm font-semibold text-white cursor-pointer">
              Publish Task
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#15151B] p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#F5F2EC]">Existing Tasks</h3>
            {tasks.length === 0 ? (
              <p className="text-sm text-[#9E9B94]">No tasks created yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {tasks.map((t) => (
                  <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F5F2EC] truncate">{t.title}</div>
                      <div className="text-xs text-[#9E9B94]">
                        {formatMoney(t.rewardAmount, currencySymbol)} · {t.completedCount} completed · {t.status}
                        {t.deadline ? ` · Due ${formatDate(t.deadline)}` : ''}
                      </div>
                    </div>
                    <button type="button" onClick={() => deleteTask(t.id)} className="p-2 text-[#9E9B94] hover:text-[#EF4444] cursor-pointer" aria-label="Delete task">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'submissions' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] divide-y divide-white/[0.06]">
          {submissions.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">No task proof submissions yet.</p>
          ) : (
            submissions.map((s) => (
              <div key={s.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#F5F2EC]">
                    {s.taskTitle} · <span className="font-mono-num text-[#E5C158]">{formatMoney(s.rewardAmount, currencySymbol)}</span>
                  </div>
                  <div className="text-xs text-[#9E9B94]">
                    {s.userName} ({s.userCode}) · {formatDateTime(s.createdAt)} ·{' '}
                    <span className={statusColorClass(s.status)}>{s.status}</span>
                  </div>
                  {s.proofText && <p className="text-xs text-[#D6D3CD]">{s.proofText}</p>}
                  {safeHref(s.proofImageUrl) && (
                    <a href={safeHref(s.proofImageUrl)!} target="_blank" rel="noopener noreferrer" className="inline-block text-xs text-[#E5C158] hover:underline">
                      View proof screenshot
                    </a>
                  )}
                </div>
                {s.status === 'PENDING' && (
                  <div className="flex gap-2 shrink-0">
                    <button type="button" onClick={() => reviewSubmission(s.id, 'APPROVED')} className="min-h-[38px] rounded-lg bg-[#D4AF37] px-4 text-xs font-semibold text-[#08080A] cursor-pointer">
                      Approve & Pay
                    </button>
                    <button type="button" onClick={() => reviewSubmission(s.id, 'REJECTED')} className="min-h-[38px] rounded-lg border border-[#DC2626]/40 px-4 text-xs text-[#FCA5A5] cursor-pointer">
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {section === 'videos' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={createVideo} className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#15151B] p-5 space-y-3 h-fit">
            <h3 className="text-base font-semibold text-[#F5F2EC]">Upload / Publish Video</h3>
            <input required value={vTitle} onChange={(e) => setVTitle(e.target.value)} placeholder="Video title" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            <textarea rows={2} value={vDesc} onChange={(e) => setVDesc(e.target.value)} placeholder="Description" className="w-full rounded-lg border border-white/10 bg-[#0F0F13] p-3 text-sm text-[#F5F2EC]" />
            <input required type="url" value={vUrl} onChange={(e) => setVUrl(e.target.value)} placeholder="Video URL (YouTube or direct MP4 https://)" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            <div className="grid grid-cols-2 gap-3">
              <input value={vCategory} onChange={(e) => setVCategory(e.target.value)} placeholder="Category" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
              <input value={vDuration} onChange={(e) => setVDuration(e.target.value)} placeholder="Duration (e.g. 08:24)" className="min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            </div>
            <label className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-xs text-[#D6D3CD] cursor-pointer">
              <Upload className="h-4 w-4 text-[#E5C158]" />
              <span>{vThumb ? 'Thumbnail uploaded' : 'Upload thumbnail image'}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => uploadTo(e, setVThumb)} />
            </label>
            <button type="submit" className="w-full min-h-[44px] rounded-lg bg-[#DC2626] text-sm font-semibold text-white cursor-pointer">
              Publish Video
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#15151B] p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#F5F2EC]">Published Videos</h3>
            {videos.length === 0 ? (
              <p className="text-sm text-[#9E9B94]">No videos uploaded yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {videos.map((v) => (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F5F2EC] truncate">{v.title}</div>
                      <div className="text-xs text-[#9E9B94]">
                        {v.category} · {v.views} views · {formatDate(v.publishedAt)}
                      </div>
                    </div>
                    <button type="button" onClick={() => deleteVideo(v.id)} className="p-2 text-[#9E9B94] hover:text-[#EF4444] cursor-pointer" aria-label="Delete video">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'posts' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={createPost} className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#15151B] p-5 space-y-3 h-fit">
            <h3 className="text-base font-semibold text-[#F5F2EC]">Publish Post / Announcement</h3>
            <select value={pType} onChange={(e) => setPType(e.target.value as 'POST' | 'ANNOUNCEMENT')} className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]">
              <option value="POST">Community Post</option>
              <option value="ANNOUNCEMENT">Official Announcement</option>
            </select>
            <input required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Title" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            <textarea required rows={4} value={pContent} onChange={(e) => setPContent(e.target.value)} placeholder="Write your post content..." className="w-full rounded-lg border border-white/10 bg-[#0F0F13] p-3 text-sm text-[#F5F2EC]" />
            <label className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-xs text-[#D6D3CD] cursor-pointer">
              <Upload className="h-4 w-4 text-[#E5C158]" />
              <span>{pImage ? 'Image attached' : 'Attach image (optional)'}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => uploadTo(e, setPImage)} />
            </label>
            <button type="submit" className="w-full min-h-[44px] rounded-lg bg-[#DC2626] text-sm font-semibold text-white cursor-pointer">
              Publish Now
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#15151B] p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#F5F2EC]">Published Posts</h3>
            {posts.length === 0 ? (
              <p className="text-sm text-[#9E9B94]">No posts yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {posts.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F5F2EC] truncate">{p.title}</div>
                      <div className="text-xs text-[#9E9B94]">
                        {p.type} · {p.likes?.length || 0} likes · {p.commentsCount || 0} comments · {formatDate(p.createdAt)}
                      </div>
                    </div>
                    <button type="button" onClick={() => deletePost(p.id)} className="p-2 text-[#9E9B94] hover:text-[#EF4444] cursor-pointer" aria-label="Delete post">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
