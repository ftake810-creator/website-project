import React, {useEffect, useState} from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  Film,
  MessageSquare,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {apiRequest} from '../lib/api';
import {ASSETS} from '../lib/assets';
import {formatDate, formatDateTime, formatMoney, safeHref} from '../lib/format';
import {SuperAdminBadge} from './SuperAdminBadge';

interface DashboardViewProps {
  currencySymbol: string;
  onNavigate: (tab: string) => void;
  onWalletUpdated?: (wallet: Record<string, any>) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currencySymbol,
  onNavigate,
  onWalletUpdated,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<any>('/api/dashboard');
      setData(res);
      if (onWalletUpdated && res.wallet) onWalletUpdated(res.wallet);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-36 rounded-2xl bg-[#15151B]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-[#15151B]" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-64 rounded-2xl bg-[#15151B]" />
          <div className="h-64 rounded-2xl bg-[#15151B]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-[#DC2626]/40 bg-[#DC2626]/10 p-6 text-sm text-[#FCA5A5]">
        <p>{error || 'Failed to load dashboard data.'}</p>
        <button
          type="button"
          onClick={load}
          className="mt-4 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const {user, wallet, completedTasksCount, availableTasksCount, referralCount} = data;

  return (
    <div className="space-y-8">
      {/* Member Identity & Wallet Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#0F0F13]">
        <img
          src={ASSETS.heroLounge}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="relative z-10 flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5">
            {user.role === 'SUPER_ADMIN' && (
              <div className="mb-3 inline-block">
                <SuperAdminBadge role={user.role} />
              </div>
            )}
            <div className="text-xs text-[#9E9B94] flex flex-wrap items-center gap-2">
              <span className="font-mono-num text-[#E5C158]">{user.userCode}</span>
              <span aria-hidden="true">·</span>
              <span>{user.phoneVerified ? 'Phone Verified' : 'Phone Unverified'}</span>
              <span aria-hidden="true">·</span>
              <span>18+ Confirmed</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#F5F2EC] text-balance">
              Welcome back, {user.name}
            </h1>
            {!user.phoneVerified && (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#E5C158] hover:underline cursor-pointer pt-1"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Verify your phone number to complete account verification</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-5 lg:text-right">
            <div>
              <div className="text-xs text-[#A3A09A]">Total Wallet Balance</div>
              <div className="font-mono-num text-3xl sm:text-4xl font-semibold text-[#E5C158] mt-1">
                {formatMoney(wallet.balance, currencySymbol)}
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="min-h-[44px] rounded-lg bg-[#DC2626] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B91C1C] transition-colors cursor-pointer whitespace-nowrap"
              >
                Open Wallet
              </button>
              {(user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="min-h-[44px] rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-4 py-2.5 text-sm font-semibold text-[#E5C158] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Admin Panel
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('referrals')}
          className="text-left rounded-xl border border-white/[0.08] bg-[#15151B] p-5 hover:border-[#D4AF37]/30 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#A3A09A]">
            <span className="text-xs">Referral Earnings</span>
            <Users className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <div className="mt-2 font-mono-num text-xl sm:text-2xl font-semibold text-[#F5F2EC]">
            {formatMoney(wallet.totalEarnedReferrals, currencySymbol)}
          </div>
          <div className="mt-1 text-xs text-[#9E9B94]">{referralCount} invited members</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left rounded-xl border border-white/[0.08] bg-[#15151B] p-5 hover:border-[#D4AF37]/30 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#A3A09A]">
            <span className="text-xs">Completed Tasks</span>
            <CheckCircle2 className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <div className="mt-2 font-mono-num text-xl sm:text-2xl font-semibold text-[#F5F2EC]">
            {completedTasksCount}
          </div>
          <div className="mt-1 text-xs text-[#9E9B94]">
            {formatMoney(wallet.totalEarnedTasks, currencySymbol)} earned
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left rounded-xl border border-white/[0.08] bg-[#15151B] p-5 hover:border-[#DC2626]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#A3A09A]">
            <span className="text-xs">Available Tasks</span>
            <ClipboardList className="h-4 w-4 text-[#DC2626]" />
          </div>
          <div className="mt-2 font-mono-num text-xl sm:text-2xl font-semibold text-[#F5F2EC]">
            {availableTasksCount}
          </div>
          <div className="mt-1 text-xs text-[#9E9B94]">Open for proof submission</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="text-left rounded-xl border border-white/[0.08] bg-[#15151B] p-5 hover:border-[#D4AF37]/30 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#A3A09A]">
            <span className="text-xs">Total Deposited</span>
            <Wallet className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <div className="mt-2 font-mono-num text-xl sm:text-2xl font-semibold text-[#F5F2EC]">
            {formatMoney(wallet.totalDeposited, currencySymbol)}
          </div>
          <div className="mt-1 text-xs text-[#9E9B94]">
            Withdrawn {formatMoney(wallet.totalWithdrawn, currencySymbol)}
          </div>
        </button>
      </section>

      {/* Content columns */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Available Tasks & Latest Videos */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#F5F2EC]">Available Tasks</h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-[#E5C158] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View all</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {data.availableTasks.length === 0 ? (
              <p className="py-6 text-sm text-[#9E9B94]">
                No tasks have been published yet. Administrators can create tasks from the Admin Panel.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {data.availableTasks.map((task: any) => (
                  <div key={task.id} className="flex items-center justify-between gap-4 py-3.5">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F5F2EC] truncate">{task.title}</div>
                      <div className="mt-0.5 text-xs text-[#9E9B94] flex items-center gap-2">
                        <span>{task.category}</span>
                        {task.deadline && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Due {formatDate(task.deadline)}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-semibold text-[#E5C158]">
                        +{formatMoney(task.rewardAmount, currencySymbol)}
                      </div>
                      <div className="text-[11px] text-[#9E9B94]">
                        {task.mySubmission ? task.mySubmission.status : 'Available'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#F5F2EC]">Latest Videos</h2>
              <button
                type="button"
                onClick={() => onNavigate('videos')}
                className="text-xs font-medium text-[#E5C158] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Open library</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {data.latestVideos.length === 0 ? (
              <p className="py-6 text-sm text-[#9E9B94]">
                No videos published yet. New member releases appear here automatically.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {data.latestVideos.slice(0, 4).map((video: any) => (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => onNavigate('videos')}
                    className="group text-left overflow-hidden rounded-xl border border-white/[0.06] bg-[#0F0F13] hover:border-[#D4AF37]/40 transition-colors cursor-pointer"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[#08080A]">
                      <img
                        src={safeHref(video.thumbnailUrl) || ASSETS.videoFallback}
                        alt={video.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <Film className="absolute bottom-2.5 right-2.5 h-4 w-4 text-[#E5C158]" />
                    </div>
                    <div className="p-3">
                      <div className="text-sm font-medium text-[#F5F2EC] line-clamp-1">
                        {video.title}
                      </div>
                      <div className="mt-1 text-xs text-[#9E9B94]">
                        {video.category} · {video.views} views
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Latest Posts & Notifications */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#F5F2EC]">Latest Posts</h2>
              <button
                type="button"
                onClick={() => onNavigate('posts')}
                className="text-xs font-medium text-[#E5C158] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View feed</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {data.latestPosts.length === 0 ? (
              <p className="py-6 text-sm text-[#9E9B94]">
                No community posts or announcements yet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {data.latestPosts.slice(0, 4).map((post: any) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onNavigate('posts')}
                    className="w-full text-left py-3.5 hover:opacity-85 transition-opacity cursor-pointer"
                  >
                    <div className="text-xs text-[#9E9B94] flex items-center gap-2">
                      <span className={post.type === 'ANNOUNCEMENT' ? 'text-[#E5C158] font-medium' : ''}>
                        {post.type === 'ANNOUNCEMENT' ? 'Announcement' : 'Post'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(post.createdAt)}</span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-[#F5F2EC] line-clamp-1">
                      {post.title}
                    </div>
                    <div className="mt-1 text-xs text-[#9E9B94] flex items-center gap-3">
                      <span>{post.likesCount} likes</span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" /> {post.commentsCount}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#F5F2EC] flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#E5C158]" />
                <span>Notifications</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-medium text-[#E5C158] hover:underline cursor-pointer"
              >
                See all
              </button>
            </div>
            {data.notifications.length === 0 ? (
              <p className="py-4 text-sm text-[#9E9B94]">No notifications yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {data.notifications.slice(0, 4).map((n: any) => (
                  <div key={n.id} className="py-3">
                    <div className="text-sm font-medium text-[#F5F2EC]">{n.title}</div>
                    <p className="mt-0.5 text-xs text-[#A3A09A] line-clamp-2">{n.message}</p>
                    <div className="mt-1 text-[11px] text-[#9E9B94]">{formatDateTime(n.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
            <h2 className="text-lg font-semibold text-[#F5F2EC]">Account Information</h2>
            <dl className="mt-4 divide-y divide-white/[0.06] text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9E9B94]">Member ID</dt>
                <dd className="font-mono-num text-[#E5C158]">{user.userCode}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9E9B94]">Username</dt>
                <dd className="text-[#F5F2EC]">@{user.username}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9E9B94]">Phone</dt>
                <dd className="font-mono-num text-[#F5F2EC]">{user.phone}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9E9B94]">Referral Code</dt>
                <dd className="font-mono-num text-[#E5C158]">{user.referralCode}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9E9B94]">Status</dt>
                <dd className="text-[#F5F2EC]">{user.status}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
