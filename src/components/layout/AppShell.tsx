import React, { useState } from 'react';
import { UserButton } from '@clerk/react';
import {
  LayoutDashboard,
  Users,
  Building2,
  Compass,
  CalendarCheck2,
  StickyNote,
  Landmark,
  MessageCircle,
  Bell,
  UserCog,
  Settings,
  Search,
  Moon,
  Sun,
  Download,
  Wifi,
  WifiOff,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  X,
  Menu,
} from 'lucide-react';
import type { NavTab } from '../../types/crm';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { PropexLogoMark } from '../brand/PropexLogoMark';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  installPrompt: BeforeInstallPromptEvent | null;
  onTriggerInstall: () => void;
  isStandalone: boolean;
  clerkEnabled?: boolean;
  onSignOut?: () => Promise<void> | void;
  waUnreadCount?: number;
  dueNotesCount?: number;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  onTabChange,
  globalSearch,
  onGlobalSearchChange,
  darkMode,
  onToggleDarkMode,
  installPrompt,
  onTriggerInstall,
  isStandalone,
  clerkEnabled = false,
  onSignOut,
  waUnreadCount = 0,
  dueNotesCount = 0,
  children,
}: AppShellProps) {
  const {
    currentUser,
    canAccessSection,
    isAdmin,
    logout,
  } = useAuth();
  const { isOnline, offlineQueue, agency } = useCRM();
  const { t, navLabel } = useLanguage();
  useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'dashboard', label: navLabel('dashboard'), icon: <LayoutDashboard className="h-5 w-5" /> },
    { id: 'catalog', label: navLabel('catalog'), icon: <Compass className="h-5 w-5" /> },
    { id: 'leads', label: navLabel('leads'), icon: <Users className="h-5 w-5" /> },
    { id: 'properties', label: navLabel('properties'), icon: <Building2 className="h-5 w-5" /> },
    { id: 'visits', label: navLabel('visits'), icon: <CalendarCheck2 className="h-5 w-5" /> },
    {
      id: 'notes',
      label: navLabel('notes'),
      icon: <StickyNote className="h-5 w-5" />,
      badge: dueNotesCount,
    },
    { id: 'finance', label: navLabel('finance'), icon: <Landmark className="h-5 w-5" /> },
    { id: 'templates', label: navLabel('templates'), icon: <MessageCircle className="h-5 w-5" /> },
    {
      id: 'wa_notifications',
      label: navLabel('wa_notifications'),
      icon: <Bell className="h-5 w-5" />,
      badge: waUnreadCount,
    },
    { id: 'staff', label: navLabel('staff'), icon: <UserCog className="h-5 w-5" /> },
    { id: 'settings', label: navLabel('settings'), icon: <Settings className="h-5 w-5" /> },
  ];

  const visibleNav = navItems.filter((item) => canAccessSection(item.id));

  return (
    <div className="min-h-screen bg-alabaster dark:bg-obsidian text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col sticky top-0 h-screen border-r border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/95 transition-all duration-300 z-30 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-3 overflow-hidden">
            <PropexLogoMark size="md" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-display font-extrabold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                  {agency?.name || 'Propex'}
                </p>
                <p className="text-[11px] font-semibold text-gold-600 dark:text-gold-400 truncate">
                  by Kivex Technology
                </p>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 ${
                  active
                    ? 'bg-royal-600 text-white shadow-royal-glow'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
                title={collapsed ? item.label : undefined}
              >
                <span className={active ? 'text-gold-300' : 'text-slate-400'}>{item.icon}</span>
                {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                {!collapsed && item.badge && item.badge > 0 ? (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold inline-flex items-center justify-center tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-emerald-500 text-white'
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* User Profile & Role Switcher */}
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
          {!collapsed && currentUser && (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70">
              <div className="flex items-center gap-2.5">
                <div
                  className="h-8 w-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                  style={{ backgroundColor: currentUser.avatarColor }}
                >
                  {currentUser.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {currentUser.name}
                  </p>
                  <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-royal-50 dark:bg-royal-900/50 text-royal-700 dark:text-royal-300">
                    {isAdmin ? 'Admin' : currentUser.role.replace('_', ' ')}
                  </span>
                </div>
              </div>
            </div>
          )}

          <button
            onClick={() => void (onSignOut ? onSignOut() : logout())}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
          >
            <LogOut className="h-4 w-4" />
            {!collapsed && <span>{t('nav.signOut')}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Dismissible PWA Install Banner */}
        {!isStandalone && !bannerDismissed && (
          <div className="bg-gradient-to-r from-royal-700 via-royal-600 to-royal-700 text-white px-4 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm border-b border-gold-400/30">
            <div className="flex items-center gap-2.5 min-w-0">
              <Download className="h-4 w-4 text-gold-300 shrink-0" />
              <p className="truncate font-medium">
                Install <strong>Protex</strong> for offline site-visit access &amp; native speed.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={onTriggerInstall}
                className="px-3 py-1 rounded-lg bg-gold-500 hover:bg-gold-400 text-slate-950 font-bold text-xs transition"
              >
                {installPrompt ? 'Install App' : 'How to Install'}
              </button>
              <button
                onClick={() => setBannerDismissed(true)}
                className="p-1 rounded-lg hover:bg-white/15"
                aria-label="Dismiss install banner"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Top Header */}
        <header className="sticky top-0 z-20 h-16 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 md:hidden">
            <PropexLogoMark size="sm" />
            <div className="min-w-0 leading-tight">
              <span className="font-display font-extrabold text-sm truncate block max-w-[125px]">
                {agency?.name || 'Propex'}
              </span>
              <span className="text-[9px] font-semibold text-gold-600 dark:text-gold-400 truncate block">
                by Kivex Technology
              </span>
            </div>
          </div>

          <div className="flex-1 max-w-md relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              placeholder={t('common.searchPlaceholder')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 pl-10 pr-4 py-2 text-sm focus:border-royal-600 focus:ring-2 focus:ring-royal-600/20 outline-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Single Actual Role Badge */}
            {currentUser && (
              <span
                className={`hidden sm:inline-flex items-center px-3 py-1 rounded-full text-xs font-bold capitalize ${
                  isAdmin
                    ? 'bg-royal-600 text-white shadow-sm'
                    : 'bg-gold-50 text-gold-700 border border-gold-300/70'
                }`}
              >
                {isAdmin ? 'Admin' : currentUser.role.replace('_', ' ')}
              </span>
            )}

            {/* Offline / Sync Indicator */}
            <div
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                isOnline
                  ? 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span>
                {isOnline ? 'Synced' : `Offline (${offlineQueue.length})`}
              </span>
            </div>

            <button
              onClick={() => onTabChange('settings')}
              className={`md:hidden p-2 rounded-xl border transition ${
                activeTab === 'settings'
                  ? 'border-royal-600 bg-royal-50 text-royal-600'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
              aria-label="Open Settings"
              title="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>

            <button
              onClick={onToggleDarkMode}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              aria-label="Toggle dark mode"
              title="Toggle Slate-Obsidian Dark Mode"
            >
              {darkMode ? <Sun className="h-4 w-4 text-gold-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {clerkEnabled && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void (onSignOut ? onSignOut() : logout())}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 transition"
                  title="Sign out and switch Google account"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Switch Account
                </button>
                <UserButton />
              </div>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-3.5 sm:p-6 max-w-[1600px] w-full mx-auto animate-fade-up">{children}</main>
      </div>

      {/* Mobile More / Menu Sheet (capped & scrollable) */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-sm flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation Menu"
            className="w-full max-h-[82vh] rounded-t-3xl bg-white dark:bg-[#15131E] border-t border-slate-200 dark:border-[#262335] flex flex-col overflow-hidden animate-slide-up pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 flex justify-center shrink-0">
              <div className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>
            <div className="px-5 py-3 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="min-w-0">
                <span className="font-display font-extrabold text-sm block truncate">
                  {agency?.name || 'Propex'}
                </span>
                <span className="text-[10px] font-semibold text-gold-600 dark:text-gold-400">
                  by Kivex Technology
                </span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5 overscroll-contain">
              {visibleNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onTabChange(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                    activeTab === item.id
                      ? 'bg-royal-600 text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.icon}
                  <span className="flex-1 text-left truncate">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold inline-flex items-center justify-center tabular-nums ${
                        activeTab === item.id ? 'bg-white/20 text-white' : 'bg-emerald-500 text-white'
                      }`}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            <div className="px-4 pt-2 border-t border-slate-100 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void (onSignOut ? onSignOut() : logout());
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out / Switch Account</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Horizontally Scrollable Bottom Navigation Rail */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#111018]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#262335] px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center gap-1 overflow-x-auto no-scrollbar snap-x flex-nowrap overscroll-x-contain"
      >
        {visibleNav.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative snap-start shrink-0 min-w-[66px] flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-bold transition ${
                active
                  ? 'bg-royal-50 dark:bg-royal-900/35 text-royal-600 dark:text-royal-300'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="relative">
                {item.icon}
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-emerald-500 text-white text-[9px] font-extrabold inline-flex items-center justify-center tabular-nums">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                ) : null}
              </span>
              <span className="max-w-[64px] truncate">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="snap-start shrink-0 min-w-[62px] flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
        >
          <Menu className="h-5 w-5" />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
