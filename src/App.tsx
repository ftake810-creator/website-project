import React, {useEffect, useState} from 'react';
import {
  Bell,
  Bookmark,
  ClipboardList,
  Crown,
  FileText,
  Flame,
  FolderOpen,
  Home,
  Info,
  Mail,
  Menu,
  MessageSquare,
  Search,
  Shield,
  Sparkles,
  TrendingUp,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {AgeGate} from './components/AgeGate';
import {NotificationsView} from './components/NotificationsView';
import {OfflineIndicator, PWAInstallButton} from './components/PWAWidgets';
import {PostsView} from './components/PostsView';
import {ProfileView} from './components/ProfileView';
import {ReferralsView} from './components/ReferralsView';
import {SuperAdminBadge} from './components/SuperAdminBadge';
import {TasksView} from './components/TasksView';
import {WalletView} from './components/WalletView';
import {AdminPanel} from './components/admin/AdminPanel';
import {StreamingAdminDashboard} from './components/admin/StreamingAdminDashboard';
import {AuthModal} from './components/streaming/AuthModal';
import {BrowseVideosView} from './components/streaming/BrowseVideosView';
import {HomeView} from './components/streaming/HomeView';
import {InfoPages} from './components/streaming/InfoPages';
import {LibraryView} from './components/streaming/LibraryView';
import {VideoPlayerView} from './components/streaming/VideoPlayerView';
import {apiRequest, setAuthToken} from './lib/api';
import {ASSETS} from './lib/assets';
import {formatMoney} from './lib/format';

type TabKey =
  | 'home'
  | 'trending'
  | 'new'
  | 'most-viewed'
  | 'categories'
  | 'premium'
  | 'watch'
  | 'library'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'tasks'
  | 'posts'
  | 'wallet'
  | 'referrals'
  | 'notifications'
  | 'profile'
  | 'admin';

const AGE_KEY = 'pompom_age_verified_18';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [ageVerified, setAgeVerified] = useState(() => {
    try {
      return window.localStorage.getItem(AGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [publicSettings, setPublicSettings] = useState<any>(null);
  const [user, setUser] = useState<Record<string, any> | null>(null);
  const [wallet, setWallet] = useState<Record<string, any> | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [previousBrowseTab, setPreviousBrowseTab] = useState<TabKey>('home');
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [adminMode, setAdminMode] = useState<'streaming' | 'community'>('streaming');

  const currencySymbol = publicSettings?.currencySymbol || '৳';
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const isGuest = Boolean(user?.isGuest);

  const ensureGuestSession = async () => {
    try {
      const guest = await apiRequest<any>('/api/auth/guest', {method: 'POST'});
      if (guest?.token) setAuthToken(guest.token);
      if (guest?.user) {
        setUser(guest.user);
        setWallet(guest.wallet || {balance: 0});
      }
    } catch {
      // ignore if guest creation disabled
    }
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      let pub: any = null;
      try {
        pub = await apiRequest<any>('/api/public/settings');
        if (active) setPublicSettings(pub);
      } catch {
        // continue
      }

      try {
        const me = await apiRequest<any>('/api/auth/me');
        if (active && me?.user) {
          setUser(me.user);
          setWallet(me.wallet || {balance: 0});
          setUnreadCount(me.unreadCount || 0);
        } else if (active && pub?.guestBrowsingEnabled !== false) {
          await ensureGuestSession();
        }
      } catch {
        if (active && pub?.guestBrowsingEnabled !== false) {
          await ensureGuestSession();
        }
      } finally {
        if (active) {
          // Deep link check ?v=<id>
          const params = new URLSearchParams(window.location.search);
          const v = params.get('v');
          if (v) {
            setSelectedVideoId(v);
            setActiveTab('watch');
          }
          setBooting(false);
        }
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleConfirmAge = async () => {
    try {
      window.localStorage.setItem(AGE_KEY, 'true');
    } catch {
      // ignore storage error
    }
    setAgeVerified(true);
    if (!user && publicSettings?.guestBrowsingEnabled !== false) {
      await ensureGuestSession();
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', {method: 'POST'});
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setWallet(null);
    setUnreadCount(0);
    setActiveTab('home');
    setMobileMenuOpen(false);
    if (publicSettings?.guestBrowsingEnabled !== false) {
      await ensureGuestSession();
    }
  };

  const navigate = (tab: string, category?: string) => {
    const validTabs: TabKey[] = [
      'home',
      'trending',
      'new',
      'most-viewed',
      'categories',
      'premium',
      'watch',
      'library',
      'about',
      'contact',
      'privacy',
      'tasks',
      'posts',
      'wallet',
      'referrals',
      'notifications',
      'profile',
      'admin',
    ];
    if (tab === 'videos') {
      tab = 'home';
    }
    if (validTabs.includes(tab as TabKey)) {
      if (category) {
        setSelectedCategory(category);
      } else if (tab === 'categories' && !category) {
        setSelectedCategory('All');
      }
      setActiveTab(tab as TabKey);
      setMobileMenuOpen(false);
      window.history.replaceState({}, '', window.location.pathname);
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  };

  const openVideo = (videoId: string) => {
    if (activeTab !== 'watch') {
      setPreviousBrowseTab(activeTab);
    }
    setSelectedVideoId(videoId);
    setActiveTab('watch');
    setMobileMenuOpen(false);
    window.history.replaceState({}, '', `${window.location.pathname}?v=${encodeURIComponent(videoId)}`);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
    setSelectedCategory('All');
    setActiveTab('categories');
    setMobileMenuOpen(false);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center gap-4">
        <div className="relative h-14 w-14 overflow-hidden rounded-2xl border border-[#D4AF37]/50">
          <img
            src={ASSETS.emblem}
            alt="POM POM GROUP"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <Crown className="absolute top-0.5 right-0.5 h-3.5 w-3.5 text-[#E5C158]" />
        </div>
        <div className="font-display text-lg tracking-[0.2em] text-[#E5C158]">POM POM GROUP</div>
      </div>
    );
  }

  if (!ageVerified && publicSettings?.ageGateEnabled !== false) {
    return (
      <>
        <AgeGate onConfirm={handleConfirmAge} />
        <OfflineIndicator />
      </>
    );
  }

  const primarySidebar: {key: TabKey; label: string; icon: typeof Home}[] = [
    {key: 'home', label: 'Home', icon: Home},
    {key: 'trending', label: 'Trending', icon: Flame},
    {key: 'new', label: 'New Videos', icon: Sparkles},
    {key: 'most-viewed', label: 'Most Viewed', icon: TrendingUp},
    {key: 'categories', label: 'Categories', icon: FolderOpen},
    {key: 'premium', label: 'Premium', icon: Crown},
    {key: 'library', label: 'My Library', icon: Bookmark},
  ];

  const communitySidebar: {key: TabKey; label: string; icon: typeof Home}[] = [
    {key: 'posts', label: 'Community', icon: MessageSquare},
    {key: 'tasks', label: 'Tasks', icon: ClipboardList},
    {key: 'wallet', label: 'Wallet', icon: Wallet},
    {key: 'referrals', label: 'Referrals', icon: Users},
  ];

  const infoSidebar: {key: TabKey; label: string; icon: typeof Home}[] = [
    {key: 'about', label: 'About Us', icon: Info},
    {key: 'contact', label: 'Contact & DMCA', icon: Mail},
    {key: 'privacy', label: 'Privacy Policy', icon: FileText},
  ];

  const mobileTabs: {key: TabKey; label: string; icon: typeof Home}[] = [
    {key: 'home', label: 'Home', icon: Home},
    {key: 'trending', label: 'Trending', icon: Flame},
    {key: 'categories', label: 'Categories', icon: FolderOpen},
    {key: 'library', label: 'Library', icon: Bookmark},
    isAdmin
      ? {key: 'admin', label: 'Admin', icon: Shield}
      : {key: 'profile', label: 'Account', icon: User},
  ];

  const renderSidebarLinks = () => (
    <div className="space-y-5">
      <div className="space-y-1">
        {primarySidebar.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.key)}
              className={`w-full min-h-[42px] flex items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#ed003b] text-white'
                  : 'text-[#C4C4CC] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="border-t border-white/[0.07] pt-4 space-y-1">
        <div className="px-3.5 pb-1 text-[11px] font-medium text-[#7D7D87]">Community</div>
        {communitySidebar.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (isGuest && (item.key === 'wallet' || item.key === 'tasks' || item.key === 'referrals')) {
                  setAuthModalOpen(true);
                  return;
                }
                navigate(item.key);
              }}
              className={`w-full min-h-[38px] flex items-center gap-3 rounded-xl px-3.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#ed003b] text-white'
                  : 'text-[#9E9EA7] hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
        {isAdmin && (
          <button
            type="button"
            onClick={() => navigate('admin')}
            className={`w-full min-h-[42px] mt-2 flex items-center gap-3 rounded-xl px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'admin'
                ? 'bg-[#D4AF37] text-[#050505]'
                : 'border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#E5C158] hover:bg-[#D4AF37]/20'
            }`}
          >
            <Shield className="h-4 w-4 shrink-0" />
            <span>Admin Dashboard</span>
          </button>
        )}
      </div>

      <div className="border-t border-white/[0.07] pt-4 space-y-1">
        {infoSidebar.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.key)}
              className={`w-full min-h-[36px] flex items-center gap-3 rounded-xl px-3.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'text-[#ff1680]' : 'text-[#7D7D87] hover:text-[#D6D6DC]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#050505] text-[#F5F5F7] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-white/[0.07] bg-[#0A0A0D]">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-2.5 px-5 h-16 border-b border-white/[0.07] text-left cursor-pointer"
        >
          <div className="relative h-8 w-8 rounded-lg border border-[#D4AF37]/50 overflow-hidden shrink-0">
            <img
              src={ASSETS.emblem}
              alt="POM POM GROUP"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 flex items-center gap-1.5">
            <Crown className="h-3.5 w-3.5 text-[#E5C158] shrink-0" />
            <span className="font-display text-xs font-bold tracking-[0.1em] text-[#E5C158] truncate">
              POM POM
            </span>
            <span className="rounded bg-[#ed003b] px-1 py-0.5 text-[9px] font-bold text-white leading-none shrink-0">
              18+
            </span>
          </div>
        </button>

        <nav className="flex-1 overflow-y-auto px-3 py-4">{renderSidebarLinks()}</nav>

        <div className="border-t border-white/[0.07] p-4 space-y-2.5">
          {isAdmin && <SuperAdminBadge role={user!.role} compact />}
          {isGuest ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full min-h-[38px] rounded-lg bg-[#ed003b] text-xs font-semibold text-white hover:bg-[#c90032] cursor-pointer"
            >
              Sign In / Register
            </button>
          ) : (
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9E9EA7] truncate">{user?.name}</span>
              <span className="font-mono-num font-semibold text-[#E5C158] shrink-0">
                {formatMoney(wallet?.balance || 0, currencySymbol)}
              </span>
            </div>
          )}
          <PWAInstallButton />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/80"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full bg-[#0A0A0D] border-r border-white/[0.08] flex flex-col">
            <div className="flex items-center justify-between px-4 h-14 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-[#E5C158]" />
                <span className="font-display text-xs font-bold tracking-[0.12em] text-[#E5C158]">
                  POM POM GROUP
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1.5 text-[#9E9EA7] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4">{renderSidebarLinks()}</nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col lg:pl-60 min-w-0">
        {/* Compact Single-Line Header */}
        <header className="sticky top-0 z-30 h-14 border-b border-white/[0.07] bg-[#050505]/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-3 pt-safe">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#D6D6DC] hover:bg-white/[0.06] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex lg:hidden items-center gap-1.5 cursor-pointer"
            >
              <Crown className="h-4 w-4 text-[#E5C158] shrink-0" />
              <span className="font-display text-xs font-bold tracking-[0.1em] text-[#E5C158] whitespace-nowrap">
                POM POM
              </span>
              <span className="rounded bg-[#ed003b] px-1 py-0.5 text-[9px] font-bold text-white leading-none">
                18+
              </span>
            </button>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex-1 max-w-md relative min-w-0"
          >
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7D7D87]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search videos..."
              aria-label="Search videos"
              className="w-full h-9 rounded-full border border-white/10 bg-[#121216] pl-9 pr-3 text-xs sm:text-sm text-white placeholder:text-[#7D7D87] focus:border-[#ed003b]"
            />
          </form>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => (isGuest ? setAuthModalOpen(true) : navigate('notifications'))}
              aria-label="Notifications"
              className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-[#D6D6DC] hover:bg-white/[0.07] cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#ed003b]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (isGuest || !user) {
                  setAuthModalOpen(true);
                } else {
                  navigate('profile');
                }
              }}
              aria-label="Account"
              className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#121216] text-xs font-medium text-white hover:border-[#ff1680] cursor-pointer whitespace-nowrap"
            >
              <User className="h-4 w-4 text-[#ff1680]" />
              <span className="hidden sm:inline">
                {isGuest ? 'Sign In' : user?.name?.split(' ')[0] || 'Account'}
              </span>
            </button>
          </div>
        </header>

        {publicSettings?.announcementsBanner && (
          <div className="border-b border-[#ed003b]/30 bg-[#ed003b]/10 px-4 lg:px-8 py-2 text-xs text-[#ffbfd0]">
            {publicSettings.announcementsBanner}
          </div>
        )}

        <main className="flex-1 px-4 py-5 lg:px-8 lg:py-7 max-w-[1440px] w-full mx-auto">
          {activeTab === 'home' && (
            <HomeView onSelectVideo={openVideo} onNavigate={navigate} />
          )}

          {(activeTab === 'trending' ||
            activeTab === 'new' ||
            activeTab === 'most-viewed' ||
            activeTab === 'categories' ||
            activeTab === 'premium') && (
            <BrowseVideosView
              section={activeTab}
              initialCategory={selectedCategory}
              searchQuery={activeTab === 'categories' ? searchQuery : ''}
              onSelectVideo={openVideo}
            />
          )}

          {activeTab === 'watch' && selectedVideoId && (
            <VideoPlayerView
              videoId={selectedVideoId}
              user={user}
              onBack={() => navigate(previousBrowseTab)}
              onSelectVideo={openVideo}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}

          {activeTab === 'library' && user && (
            <LibraryView
              user={user}
              onSelectVideo={openVideo}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}

          {(activeTab === 'about' || activeTab === 'contact' || activeTab === 'privacy') && (
            <InfoPages page={activeTab} siteInfo={publicSettings} />
          )}

          {activeTab === 'posts' && <PostsView />}
          {activeTab === 'tasks' && (
            isGuest ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-10 text-center space-y-3">
                <h2 className="text-lg font-semibold text-white">Member Account Required</h2>
                <p className="text-sm text-[#9E9EA7]">Sign in or upgrade your guest session to submit tasks and earn rewards.</p>
                <button type="button" onClick={() => setAuthModalOpen(true)} className="min-h-[42px] rounded-xl bg-[#ed003b] px-5 text-xs font-semibold text-white cursor-pointer">
                  Sign In / Register
                </button>
              </div>
            ) : (
              <TasksView currencySymbol={currencySymbol} />
            )
          )}
          {activeTab === 'wallet' && (
            isGuest ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-10 text-center space-y-3">
                <h2 className="text-lg font-semibold text-white">Member Account Required</h2>
                <p className="text-sm text-[#9E9EA7]">Create or sign in to a registered account to access your wallet ledger.</p>
                <button type="button" onClick={() => setAuthModalOpen(true)} className="min-h-[42px] rounded-xl bg-[#ed003b] px-5 text-xs font-semibold text-white cursor-pointer">
                  Sign In / Register
                </button>
              </div>
            ) : (
              <WalletView onWalletUpdated={setWallet} />
            )
          )}
          {activeTab === 'referrals' && (
            isGuest ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-10 text-center space-y-3">
                <h2 className="text-lg font-semibold text-white">Member Account Required</h2>
                <p className="text-sm text-[#9E9EA7]">Register an account to unlock your personal referral link and tracking.</p>
                <button type="button" onClick={() => setAuthModalOpen(true)} className="min-h-[42px] rounded-xl bg-[#ed003b] px-5 text-xs font-semibold text-white cursor-pointer">
                  Sign In / Register
                </button>
              </div>
            ) : (
              <ReferralsView />
            )
          )}
          {activeTab === 'notifications' && (
            <NotificationsView onNavigate={navigate} onUnreadChanged={setUnreadCount} />
          )}

          {activeTab === 'profile' && user && (
            isGuest ? (
              <div className="max-w-lg rounded-2xl border border-white/[0.08] bg-[#141418] p-6 space-y-4">
                <h1 className="text-xl font-bold text-white">Guest Session Active</h1>
                <p className="text-sm text-[#C4C4CC]">
                  You are browsing with an automatic guest account (<span className="font-mono-num text-[#E5C158]">{user.userCode}</span>). Your watch history, likes, and saved videos persist on this device. Upgrade to a registered account to keep them anywhere and unlock member features.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="min-h-[44px] rounded-xl bg-[#ed003b] px-5 text-sm font-semibold text-white hover:bg-[#c90032] cursor-pointer"
                  >
                    Sign In / Save Account
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('library')}
                    className="min-h-[44px] rounded-xl border border-white/15 px-5 text-sm font-medium text-white hover:border-[#ff1680] cursor-pointer"
                  >
                    View My Library
                  </button>
                </div>
              </div>
            ) : (
              <ProfileView
                user={user}
                onUserUpdated={(updatedUser) => setUser(updatedUser)}
                onLogout={handleLogout}
              />
            )
          )}

          {activeTab === 'admin' && user && (
            <div className="space-y-5">
              {isAdmin && (
                <div className="inline-flex gap-1 rounded-xl border border-white/[0.08] bg-[#0D0D10] p-1">
                  <button
                    type="button"
                    onClick={() => setAdminMode('streaming')}
                    className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold cursor-pointer ${
                      adminMode === 'streaming' ? 'bg-[#ed003b] text-white' : 'text-[#9E9EA7] hover:text-white'
                    }`}
                  >
                    Streaming & Adsterra
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminMode('community')}
                    className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold cursor-pointer ${
                      adminMode === 'community' ? 'bg-[#D4AF37] text-[#050505]' : 'text-[#9E9EA7] hover:text-white'
                    }`}
                  >
                    Wallet, Tasks & Community
                  </button>
                </div>
              )}

              {adminMode === 'streaming' ? (
                <StreamingAdminDashboard
                  user={user}
                  currencySymbol={currencySymbol}
                  onLogout={handleLogout}
                  onSettingsUpdated={(s) =>
                    setPublicSettings((prev: any) => ({...(prev || {}), ...s}))
                  }
                />
              ) : (
                <AdminPanel
                  user={user}
                  currencySymbol={currencySymbol}
                  onSettingsUpdated={(s) =>
                    setPublicSettings((prev: any) => ({...(prev || {}), ...s}))
                  }
                />
              )}
            </div>
          )}
        </main>

        {/* Professional Footer */}
        <footer className="border-t border-white/[0.07] bg-[#0A0A0D] px-4 lg:px-8 py-8 pb-24 lg:pb-8">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#9E9EA7]">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Crown className="h-3.5 w-3.5 text-[#E5C158]" />
                <span className="font-display tracking-[0.14em] text-[#E5C158] font-semibold">
                  POM POM GROUP
                </span>
                <span className="rounded bg-[#ed003b] px-1 py-0.5 text-[9px] font-bold text-white leading-none">
                  18+
                </span>
              </div>
              <p className="text-[11px] text-[#7D7D87]">
                Strictly adults 18+. Authorized, consenting content only. Simple entry confirmation is not jurisdiction-wide legal age verification.
              </p>
            </div>
            <div className="flex flex-wrap gap-4">
              <button type="button" onClick={() => navigate('about')} className="hover:text-white cursor-pointer">
                About Us
              </button>
              <button type="button" onClick={() => navigate('contact')} className="hover:text-white cursor-pointer">
                Contact & DMCA
              </button>
              <button type="button" onClick={() => navigate('privacy')} className="hover:text-white cursor-pointer">
                Privacy & Terms
              </button>
              <span className="text-[#7D7D87]">© {new Date().getFullYear()} POM POM GROUP</span>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Nav (5 compact items) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-white/[0.08] bg-[#0A0A0D]/95 backdrop-blur-md grid grid-cols-5 items-center pb-safe">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.key)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                active
                  ? item.key === 'admin'
                    ? 'text-[#E5C158]'
                    : 'text-[#ed003b]'
                  : 'text-[#9E9EA7]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {authModalOpen && (
        <AuthModal
          currentUser={user}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={(payload) => {
            setUser(payload.user);
            if (payload.wallet && Object.keys(payload.wallet).length > 0) {
              setWallet(payload.wallet);
            }
            if (payload.user.role === 'SUPER_ADMIN' || payload.user.role === 'ADMIN') {
              setActiveTab('admin');
            }
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
