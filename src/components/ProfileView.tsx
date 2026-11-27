import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { t } from '../lib/i18n';
import { SAMPLE_MEDIA_ASSETS } from '../lib/studioDefaults';
import { Language, PersonaType } from '../types/studio';

export function ProfileView() {
  const {
    currentUser,
    userProfile,
    isAdmin,
    adminClaimed,
    availableCredits,
    language,
    setLanguage,
    payments,
    telegramState,
    openAuthModal,
    verifyTelegramSession,
    updateProfileFields,
    claimAdmin,
    logout,
    setActiveTab,
    getAuthHeaders,
  } = useStudio();

  const dict = t(language);
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [username, setUsername] = useState(userProfile?.username || '');
  const [bio, setBio] = useState(userProfile?.bio || '');
  const [telegramUsername, setTelegramUsername] = useState(userProfile?.telegramUsername || '');
  const [persona, setPersona] = useState<PersonaType>(userProfile?.persona || 'general');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [claimPasscode, setClaimPasscode] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState(false);

  const [botStatus, setBotStatus] = useState<{
    configured: boolean;
    botUsername?: string;
    webhookActive: boolean;
  } | null>(null);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName);
      setUsername(userProfile.username || '');
      setBio(userProfile.bio || '');
      setTelegramUsername(userProfile.telegramUsername || '');
      setPersona(userProfile.persona);
    }
  }, [userProfile]);

  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/telegram/status', { headers });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setBotStatus(data);
        }
      } catch {
        // Silent fallback when bot status is unavailable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser, getAuthHeaders]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updateProfileFields({
        displayName: displayName.trim() || 'Creator',
        username: username.trim(),
        bio: bio.trim(),
        telegramUsername: telegramUsername.trim(),
        persona,
        preferredLang: language,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimPasscode.trim() || claimBusy) return;
    setClaimBusy(true);
    setClaimError(null);
    setClaimSuccess(false);
    try {
      await claimAdmin(claimPasscode);
      setClaimPasscode('');
      setClaimSuccess(true);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Admin claim failed.');
    } finally {
      setClaimBusy(false);
    }
  };

  if (!currentUser || !userProfile) {
    const isTgVerified = Boolean(telegramState.verifiedToken);
    const tgUser = telegramState.unsafeUser;
    return (
      <div className="max-w-lg mx-auto bg-[#161A23] border border-[#262C3D] rounded-2xl p-6 space-y-5 text-center">
        <img
          src={tgUser?.photo_url || SAMPLE_MEDIA_ASSETS.avatar}
          alt={tgUser?.first_name || 'Default Avatar'}
          referrerPolicy="no-referrer"
          className="w-16 h-16 rounded-full mx-auto object-cover border border-[#262C3D]"
        />
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-white">
            {isTgVerified
              ? `${tgUser?.first_name || 'Telegram Creator'}${tgUser?.username ? ` (@${tgUser.username})` : ''}`
              : language === 'km'
              ? 'គណនី Kiri AI Studio'
              : 'Kiri AI Studio Account'}
          </h2>
          <p className="text-xs text-slate-400">
            {isTgVerified
              ? language === 'km'
                ? 'សម័យ Telegram Mini App ត្រូវបានផ្ទៀងផ្ទាត់ HMAC-SHA256 រួចរាល់។ ចុះឈ្មោះ ឬចូលគណនី Kiri API ដើម្បីរក្សាទុកប្រវត្តិ និង Credits អចិន្ត្រៃយ៍។'
                : 'Telegram initData HMAC-SHA256 verified. Register or sign in with your Kiri API account to persist history, projects, and credits.'
              : language === 'km'
              ? 'ចុះឈ្មោះ ឬចូលប្រើប្រាស់តាម API ផ្ទាល់ខ្លួន (/api/v1/auth) ដើម្បីគ្រប់គ្រងប្រវត្តិ និង AI Credits។'
              : 'Register or sign in via your Modular REST API (/api/v1/auth) to access your workspace.'}
          </p>
        </div>

        {isTgVerified && (
          <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4 text-left space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Telegram Auth</span>
              <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                HMAC-SHA256 Verified
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Session Credits</span>
              <span className="text-indigo-300 font-mono-tabular font-semibold">
                {availableCredits.toLocaleString()} cr
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-sm font-medium"
          >
            {language === 'km' ? 'ចុះឈ្មោះថ្មី (Register)' : 'Register Account'}
          </button>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-slate-200 text-sm font-medium"
          >
            {dict.cta.signIn}
          </button>
        </div>
        {telegramState.isTelegramEnv && !isTgVerified && (
          <button
            type="button"
            onClick={verifyTelegramSession}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0F1219] border border-[#262C3D] text-slate-200 text-sm font-medium"
          >
            Verify Telegram Mini App Session
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Account Settings Form */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 bg-[#161A23] border border-[#262C3D] rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#262C3D]">
          <div className="flex items-center gap-3.5">
            <img
              src={userProfile.avatarUrl || SAMPLE_MEDIA_ASSETS.avatar}
              alt={userProfile.displayName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-[#262C3D]"
            />
            <div>
              <h2 className="text-base font-semibold text-white">{userProfile.displayName}</h2>
              <div className="text-xs text-slate-400">{userProfile.email}</div>
              <div className="text-xs text-indigo-400 mt-0.5">
                {userProfile.plan.toUpperCase()} · {userProfile.role.toUpperCase()} · REST API JWT
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="px-3.5 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-rose-500/50 text-xs text-slate-300 hover:text-rose-300 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            {dict.cta.signOut}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              minLength={2}
              maxLength={80}
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={64}
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Email</label>
            <input
              value={userProfile.email}
              disabled
              className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-slate-400"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Telegram Username</label>
            <input
              value={telegramUsername}
              onChange={(e) => setTelegramUsername(e.target.value)}
              placeholder="@username"
              maxLength={64}
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-medium text-slate-300">Creator Bio</label>
            <input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={500}
              placeholder="Synced with /api/v1/users"
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Creator Persona</label>
            <select
              value={persona}
              onChange={(e) => setPersona(e.target.value as PersonaType)}
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
            >
              <option value="tiktok">TikTok Creators</option>
              <option value="youtube">YouTubers</option>
              <option value="business">Small Businesses</option>
              <option value="general">General Users</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Interface Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
            >
              <option value="km">ភាសាខ្មែរ (Khmer)</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        {saveError && (
          <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
            {saveError}
          </div>
        )}

        {savedNotice && (
          <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            Settings synced with Modular REST API
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <a
            href="/api/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Swagger API Docs
          </a>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-5 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-sm font-medium"
          >
            {saving ? 'Saving...' : dict.cta.save}
          </button>
        </div>
      </form>

      {/* Right Column: Telegram Mini App Verification, Admin Claim & Billing Orders */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Smartphone className="w-4 h-4 text-indigo-400" />
            Telegram Mini App & API Auth
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {telegramState.isTelegramEnv
              ? telegramState.verifiedToken
                ? 'Telegram initData HMAC-SHA256 signature verified by backend.'
                : telegramState.verificationError || 'Telegram client detected.'
              : 'Authenticated via Kiri Modular REST API (/api/v1/auth). When opened inside Telegram, initData HMAC signatures are verified automatically.'}
          </p>
          {botStatus?.configured && botStatus.botUsername && (
            <div className="bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="text-slate-200 font-medium">@{botStatus.botUsername}</div>
                <div className="text-[11px] text-slate-400">
                  {botStatus.webhookActive ? 'Bot Webhook Connected' : 'Bot Token Active'}
                </div>
              </div>
              <a
                href={`https://t.me/${botStatus.botUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-md bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 hover:text-white"
              >
                Open Bot
              </a>
            </div>
          )}
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-[#0F1219] border border-indigo-500/40 hover:border-indigo-400 text-xs font-medium text-indigo-300 inline-flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Separate Admin Console
            </button>
          ) : (
            <form onSubmit={handleClaimAdmin} className="pt-2 border-t border-[#262C3D] space-y-2">
              <div className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
                {adminClaimed ? 'Unlock Admin Role' : 'First-Run Admin Setup'}
              </div>
              <p className="text-[11px] text-slate-400">
                {adminClaimed
                  ? 'Enter your workspace ADMIN_PASSCODE to elevate this account to Admin.'
                  : 'Set an initial workspace admin passcode (4+ chars) to claim Admin Console access.'}
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  minLength={4}
                  value={claimPasscode}
                  onChange={(e) => setClaimPasscode(e.target.value)}
                  placeholder="Admin passcode"
                  className="flex-1 bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={claimBusy || claimPasscode.trim().length < 4}
                  className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-medium text-white whitespace-nowrap"
                >
                  {claimBusy ? 'Verifying...' : adminClaimed ? 'Unlock' : 'Claim Admin'}
                </button>
              </div>
              {claimError && <p className="text-[11px] text-rose-300">{claimError}</p>}
              {claimSuccess && (
                <p className="text-[11px] text-emerald-300">Admin access granted.</p>
              )}
            </form>
          )}
        </div>

        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Billing & Upgrade Orders</h3>
          {payments.length === 0 ? (
            <p className="text-xs text-slate-500">No subscription or credit orders yet.</p>
          ) : (
            <div className="divide-y divide-[#262C3D]">
              {payments.map((pay) => (
                <div key={pay.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="text-slate-200 font-medium uppercase">{pay.planId}</div>
                    <div className="text-slate-500 font-mono-tabular">
                      ${pay.amountUsd} · +{pay.creditsAdded} cr
                    </div>
                  </div>
                  <span
                    className={
                      pay.status === 'approved'
                        ? 'text-emerald-400'
                        : pay.status === 'rejected'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }
                  >
                    {pay.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
