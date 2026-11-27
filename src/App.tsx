/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import {
  Clock,
  Grid2x2,
  Home,
  PlusSquare,
  Shield,
  User,
  Wrench,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { CreateStudioView } from './components/CreateStudioView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { ProfileView } from './components/ProfileView';
import { ToolsDirectoryView } from './components/ToolsDirectoryView';
import { AdminConsole } from './components/admin/AdminConsole';
import { StudioProvider, useStudio } from './context/StudioContext';
import { t } from './lib/i18n';
import { syncTelegramBackButton } from './lib/telegram';
import { NavTab } from './types/studio';

function StudioShell() {
  const {
    canCreate,
    availableCredits,
    isAdmin,
    language,
    activeTab,
    setActiveTab,
    openTool,
    platformSettings,
    openAuthModal,
  } = useStudio();

  const dict = t(language);

  useEffect(() => {
    const showBack = activeTab !== 'home';
    return syncTelegramBackButton(showBack, () => {
      if (activeTab === 'create') {
        setActiveTab('tools');
      } else {
        setActiveTab('home');
      }
    });
  }, [activeTab, setActiveTab]);

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: dict.nav.home, icon: Home },
    { id: 'tools', label: dict.nav.tools, icon: Grid2x2 },
    { id: 'create', label: dict.nav.create, icon: PlusSquare },
    { id: 'history', label: dict.nav.history, icon: Clock },
    { id: 'profile', label: dict.nav.profile, icon: User },
  ];

  const maintenanceBlocked =
    platformSettings.maintenanceMode && !isAdmin && (activeTab === 'create' || activeTab === 'tools');

  return (
    <div className="min-h-screen bg-[#0B0D12] text-[#F1F5F9] flex flex-col">
      {/* Desktop Top Bar (Strictly 3-Zone Contract) & Mobile Sticky Header */}
      <header className="sticky top-0 z-30 h-14 bg-[#0B0D12]/90 backdrop-blur-md border-b border-[#1E2433]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Kiri AI Studio
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 ${
                  activeTab === item.id
                    ? 'text-white border-indigo-500'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 inline-flex items-center gap-1 ${
                  activeTab === 'admin'
                    ? 'text-indigo-300 border-indigo-500'
                    : 'text-slate-400 border-transparent hover:text-indigo-300'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                {dict.nav.admin}
              </button>
            )}
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="shrink-0">
            {canCreate ? (
              <button
                type="button"
                onClick={() => openTool('chat')}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors"
              >
                {dict.cta.newCreation}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors"
              >
                {dict.cta.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
        {maintenanceBlocked ? (
          <div className="max-w-lg mx-auto bg-[#161A23] border border-[#262C3D] rounded-2xl p-6 text-center space-y-3 mt-8">
            <Wrench className="w-8 h-8 text-amber-400 mx-auto" />
            <h2 className="text-base font-semibold text-white">
              {language === 'km'
                ? 'ប្រព័ន្ធកំពុងធ្វើបច្ចុប្បន្នភាព (Maintenance Mode)'
                : 'Studio Maintenance in Progress'}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {language === 'km'
                ? 'ក្រុមការងារកំពុងកែលម្អម៉ូដែល AI។ សូមត្រឡប់មកទំព័រដើម ឬសាកល្បងម្តងទៀតបន្តិចទៀត។'
                : 'Administrators have temporarily paused generation tools for scheduled upgrades.'}
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
            >
              {dict.nav.home}
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'home' && <HomeView />}
            {activeTab === 'tools' && <ToolsDirectoryView />}
            {activeTab === 'create' && <CreateStudioView />}
            {activeTab === 'history' && <HistoryView />}
            {activeTab === 'profile' && <ProfileView />}
            {activeTab === 'admin' && <AdminConsole onExitAdmin={() => setActiveTab('home')} />}
          </>
        )}
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="hidden md:block border-t border-[#1E2433] py-5">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 flex items-center justify-between text-xs text-slate-500">
          <span>Kiri AI Studio · Telegram Mini App & Web Creation Platform</span>
          <span className="font-mono-tabular">
            {canCreate
              ? `${availableCredits.toLocaleString()} AI Credits`
              : 'Khmer & Multilingual AI Workspace'}
          </span>
        </div>
      </footer>

      {/* Mobile / Telegram Mini App Bottom 5-Tab Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0D12]/95 backdrop-blur-md border-t border-[#1E2433] pb-safe">
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  isActive ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioProvider>
        <StudioShell />
      </StudioProvider>
    </ErrorBoundary>
  );
}
