import React, {useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, ExternalLink, Upload, X} from 'lucide-react';
import {apiRequest, uploadImageFile} from '../lib/api';
import {ASSETS} from '../lib/assets';
import {formatDate, formatMoney, safeHref, statusColorClass} from '../lib/format';

export const TasksView: React.FC<{currencySymbol: string}> = ({currencySymbol}) => {
  const [tasks, setTasks] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'available' | 'history'>('available');
  const [activeTask, setActiveTask] = useState<any>(null);
  const [proofText, setProofText] = useState('');
  const [proofImageUrl, setProofImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<any>('/api/tasks');
      setTasks(res.tasks || []);
      setSubmissions(res.submissions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tasks.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadImageFile(file);
      setProofImageUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proof upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setSubmitting(true);
    setError('');
    try {
      await apiRequest(`/api/tasks/${activeTask.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({proofText, proofImageUrl}),
      });
      setToast(`Proof submitted for "${activeTask.title}". Awaiting admin review.`);
      setActiveTask(null);
      setProofText('');
      setProofImageUrl('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit proof.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F2EC]">Tasks & Rewards</h1>
          <p className="mt-1 text-sm text-[#9E9B94]">
            Submit verified completion proof to earn wallet rewards. Duplicate claims are blocked automatically.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0F0F13] p-1 self-start">
          <button
            type="button"
            onClick={() => setTab('available')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'available' ? 'bg-[#DC2626] text-white' : 'text-[#A3A09A] hover:text-[#F5F2EC]'
            }`}
          >
            Available ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'history' ? 'bg-[#DC2626] text-white' : 'text-[#A3A09A] hover:text-[#F5F2EC]'
            }`}
          >
            My Submissions ({submissions.length})
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-sm text-[#E5C158]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-3 text-sm text-[#FCA5A5]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 rounded-2xl bg-[#15151B]" />
          ))}
        </div>
      ) : tab === 'available' ? (
        tasks.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-10 text-center text-sm text-[#9E9B94]">
            No active tasks right now. Check back soon after an administrator publishes new reward tasks.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {tasks.map((task) => {
              const link = safeHref(task.linkUrl);
              return (
                <article
                  key={task.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15151B]"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0F0F13]">
                    <img
                      src={safeHref(task.imageUrl) || ASSETS.taskFallback}
                      alt={task.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#15151B] via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-4 font-mono-num text-lg font-semibold text-[#E5C158]">
                      +{formatMoney(task.rewardAmount, currencySymbol)}
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="text-xs text-[#9E9B94] flex items-center gap-2">
                      <span>{task.category}</span>
                      {task.deadline && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Due {formatDate(task.deadline)}</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-[#F5F2EC]">{task.title}</h3>
                    <p className="mt-1.5 text-sm text-[#A3A09A] line-clamp-3 flex-1">
                      {task.description}
                    </p>

                    <div className="mt-5 flex items-center gap-2.5">
                      {link && (
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3.5 text-xs font-medium text-[#D6D3CD] hover:border-[#D4AF37]/50 whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open Link</span>
                        </a>
                      )}
                      {task.mySubmission ? (
                        <div className="flex-1 min-h-[42px] rounded-lg border border-white/[0.08] bg-[#0F0F13] flex items-center justify-center text-xs font-medium">
                          <span className={statusColorClass(task.mySubmission.status)}>
                            {task.mySubmission.status}
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTask(task);
                            setError('');
                            setToast('');
                          }}
                          className="flex-1 min-h-[42px] rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white hover:bg-[#B91C1C] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Submit Proof
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#15151B]">
          {submissions.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">
              You have not submitted any task proofs yet.
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-white/[0.08] text-xs text-[#9E9B94]">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Task</th>
                  <th className="px-5 py-3.5 font-medium">Proof</th>
                  <th className="px-5 py-3.5 font-medium text-right">Reward</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 font-medium text-[#F5F2EC]">{sub.taskTitle}</td>
                    <td className="px-5 py-3.5 text-xs text-[#A3A09A] max-w-xs truncate">
                      {sub.proofText || 'Screenshot attached'}
                      {sub.reviewNote && (
                        <div className="mt-1 text-[#9E9B94]">Note: {sub.reviewNote}</div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-[#E5C158]">
                      {formatMoney(sub.rewardAmount, currencySymbol)}
                    </td>
                    <td className={`px-5 py-3.5 text-xs font-medium ${statusColorClass(sub.status)}`}>
                      {sub.status}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#9E9B94]">
                      {formatDate(sub.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Submission modal */}
      {activeTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#D4AF37]/30 bg-[#15151B] p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-[#F5F2EC]">{activeTask.title}</h2>
                <p className="mt-0.5 font-mono-num text-sm text-[#E5C158]">
                  Reward: {formatMoney(activeTask.rewardAmount, currencySymbol)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTask(null)}
                aria-label="Close modal"
                className="p-2 text-[#9E9B94] hover:text-[#F5F2EC] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitProof} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                  Completion Proof Details
                </label>
                <textarea
                  rows={4}
                  value={proofText}
                  onChange={(e) => setProofText(e.target.value)}
                  placeholder="Describe your completed action, share username/link, or verification details..."
                  className="w-full rounded-lg border border-white/10 bg-[#0F0F13] p-3 text-sm text-[#F5F2EC] focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                  Screenshot Proof (PNG/JPEG/WebP, max 3 MB)
                </label>
                <label className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 bg-[#0F0F13] px-4 py-3 text-xs text-[#D6D3CD] hover:border-[#D4AF37]/50 cursor-pointer">
                  <Upload className="h-4 w-4 text-[#E5C158]" />
                  <span>{uploading ? 'Uploading...' : proofImageUrl ? 'Screenshot uploaded — replace' : 'Upload proof screenshot'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                {proofImageUrl && (
                  <img
                    src={proofImageUrl}
                    alt="Uploaded proof preview"
                    className="mt-2 h-24 rounded-lg border border-white/10 object-cover"
                  />
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTask(null)}
                  className="min-h-[44px] rounded-lg border border-white/15 px-5 text-sm text-[#D6D3CD] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploading}
                  className="min-h-[44px] rounded-lg bg-[#DC2626] px-6 text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit Proof'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
