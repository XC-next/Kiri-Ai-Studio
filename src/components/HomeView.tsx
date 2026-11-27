import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  Cpu,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Languages,
  MessageSquare,
  Mic,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { t } from '../lib/i18n';
import { SAMPLE_MEDIA_ASSETS } from '../lib/studioDefaults';
import { PaymentOrder, PersonaType, ToolCategoryId } from '../types/studio';

const QUICK_TOOLS: Array<{
  id: ToolCategoryId;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'chat', icon: MessageSquare },
  { id: 'image', icon: ImageIcon },
  { id: 'voice', icon: Mic },
  { id: 'tts', icon: Volume2 },
  { id: 'translation', icon: Languages },
  { id: 'video', icon: Film },
  { id: 'api', icon: Cpu },
];

export function HomeView() {
  const {
    currentUser,
    userProfile,
    availableCredits,
    language,
    openTool,
    setActiveTab,
    projects,
    generations,
    models,
    plans,
    telegramState,
    openAuthModal,
    updateProfileFields,
    createProject,
    submitPaymentOrder,
    createKhqrCheckout,
    pollPaymentStatus,
  } = useStudio();

  const dict = t(language);
  const [showNewProject, setShowNewProject] = useState(false);
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projCategory, setProjCategory] = useState<PersonaType>('tiktok');
  const [creatingProj, setCreatingProj] = useState(false);

  const [upgradeTarget, setUpgradeTarget] = useState<
    'pro' | 'business' | 'credits_500' | 'credits_2000' | null
  >(null);
  const [payMethod, setPayMethod] = useState<'aba_khqr' | 'telegram_stars' | 'card'>('aba_khqr');
  const [payRef, setPayRef] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [khqrOrder, setKhqrOrder] = useState<PaymentOrder | null>(null);
  const [khqrCopied, setKhqrCopied] = useState(false);
  const [paySuccess, setPaySuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!khqrOrder || khqrOrder.status !== 'pending') return;
    const timer = window.setInterval(async () => {
      const updated = await pollPaymentStatus(khqrOrder.id);
      if (updated) {
        setKhqrOrder(updated);
        if (updated.status === 'approved') {
          setPaySuccess(
            language === 'km'
              ? `ការទូទាត់ KHQR ជោគជ័យ! +${updated.creditsAdded} Credits ត្រូវបានបញ្ចូលដោយស្វ័យប្រវត្តិ។`
              : `KHQR payment confirmed! +${updated.creditsAdded} Credits added automatically.`
          );
        }
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [khqrOrder, pollPaymentStatus, language]);

  const activePersona: PersonaType = userProfile?.persona || 'general';

  const handlePersonaSelect = async (persona: PersonaType) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    await updateProfileFields({ persona });
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projTitle.trim() || creatingProj) return;
    if (!currentUser) {
      openAuthModal('register');
      return;
    }
    setCreatingProj(true);
    try {
      await createProject({
        title: projTitle,
        description: projDesc,
        category: projCategory,
      });
      setProjTitle('');
      setProjDesc('');
      setShowNewProject(false);
    } finally {
      setCreatingProj(false);
    }
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeTarget || payBusy) return;
    if (!currentUser) {
      openAuthModal('login');
      return;
    }

    setPayError(null);
    setPayBusy(true);
    try {
      if (payMethod === 'aba_khqr') {
        const { order } = await createKhqrCheckout(upgradeTarget);
        setKhqrOrder(order);
        return;
      }

      let amountUsd = 0;
      let creditsAdded = 0;
      if (upgradeTarget === 'credits_500') {
        amountUsd = 5;
        creditsAdded = 500;
      } else if (upgradeTarget === 'credits_2000') {
        amountUsd = 15;
        creditsAdded = 2000;
      } else {
        const planObj = plans.find((p) => p.id === upgradeTarget);
        if (!planObj) return;
        amountUsd = planObj.monthlyPriceUsd;
        creditsAdded = planObj.monthlyCredits;
      }

      await submitPaymentOrder({
        planId: upgradeTarget,
        amountUsd,
        creditsAdded,
        paymentMethod: payMethod,
        referenceCode: payRef || undefined,
      });
      setUpgradeTarget(null);
      setPayRef('');
      setPaySuccess(
        language === 'km'
          ? 'សំណើបញ្ជាទិញត្រូវបានផ្ញើទៅ Admin ដើម្បីអនុម័ត។'
          : 'Order submitted for Admin verification.'
      );
      setTimeout(() => setPaySuccess(null), 5000);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to process checkout.');
    } finally {
      setPayBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. Welcome Message + 2. User Profile + 3. AI Credits Balance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Welcome Hero */}
        <div className="lg:col-span-8 bg-[#161A23] border border-[#262C3D] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-7 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-indigo-400">
                {telegramState.isTelegramEnv ? 'Telegram Mini App · Studio' : 'Kiri AI Creation Platform'}
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight text-balance">
                {userProfile
                  ? `${language === 'km' ? 'សួស្តី' : 'Welcome back'}, ${userProfile.displayName}`
                  : dict.home.welcomeTitle}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                {dict.home.welcomeSub}
              </p>
            </div>

            {/* 4 Target User Group Presets */}
            <div className="space-y-2">
              <div className="text-xs text-slate-400">
                {language === 'km' ? 'ក្រុមអ្នកប្រើប្រាស់គោលដៅ' : 'Creator Mode'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['tiktok', 'youtube', 'business', 'general'] as PersonaType[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handlePersonaSelect(p)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      activePersona === p
                        ? 'bg-indigo-600 text-white'
                        : 'bg-[#0F1219] border border-[#262C3D] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {dict.personas[p].label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400">{dict.personas[activePersona].desc}</p>
            </div>
          </div>

          <div className="md:col-span-5 relative min-h-[200px] bg-[#0F1219]">
            <img
              src={SAMPLE_MEDIA_ASSETS.hero}
              alt="Kiri AI Creative Studio"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12]/80 via-transparent to-transparent" />
          </div>
        </div>

        {/* 2. User Profile & 3. AI Credits Balance */}
        <div className="lg:col-span-4 bg-[#161A23] border border-[#262C3D] rounded-2xl p-6 flex flex-col justify-between gap-5">
          {userProfile ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={userProfile.avatarUrl || SAMPLE_MEDIA_ASSETS.avatar}
                    alt={userProfile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-[#262C3D] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {userProfile.displayName}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      @{userProfile.username || 'creator'} · {userProfile.plan.toUpperCase()}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="text-xs text-indigo-400 hover:text-indigo-300 whitespace-nowrap"
                >
                  {dict.nav.profile}
                </button>
              </div>

              <div className="pt-4 border-t border-[#262C3D] space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{dict.home.creditsBalance}</span>
                  <span className="font-mono-tabular text-slate-300">
                    {userProfile.totalGenerations} {dict.home.totalCreations}
                  </span>
                </div>
                <div className="text-3xl font-semibold text-white font-mono-tabular">
                  {userProfile.credits.toLocaleString()}
                </div>
                <div className="h-1.5 rounded-full bg-[#0F1219] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full"
                    style={{ width: `${Math.min(100, Math.round((userProfile.credits / 2500) * 100))}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openTool('workflows')}
                  className="flex-1 min-h-[42px] px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-medium whitespace-nowrap"
                >
                  {language === 'km' ? 'ឈុតយុទ្ធនាការ AI' : 'Campaign Kits'}
                </button>
                <button
                  type="button"
                  onClick={() => setUpgradeTarget('pro')}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-slate-200 text-xs font-medium whitespace-nowrap"
                >
                  {dict.cta.upgrade}
                </button>
              </div>
            </>
          ) : telegramState.verifiedToken ? (
            <div className="h-full flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="text-xs font-medium text-emerald-400">
                  Telegram Verified Session
                </div>
                <div className="text-base font-semibold text-white">
                  {telegramState.unsafeUser?.first_name || 'Telegram Creator'}{' '}
                  {telegramState.unsafeUser?.last_name || ''}
                </div>
                <div className="text-xs text-slate-400">
                  @{telegramState.unsafeUser?.username || 'telegram'} ·{' '}
                  <span className="font-mono-tabular text-indigo-300">
                    {availableCredits} session cr
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed pt-1">
                  {language === 'km'
                    ? 'ចុះឈ្មោះ ឬចូលគណនី Kiri API ដើម្បីទទួលបាន 250 Credits និងរក្សាទុកប្រវត្តិជាអចិន្ត្រៃយ៍។'
                    : 'Create instantly inside Telegram or sign in with your Kiri API account for 250 Credits.'}
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => openTool('workflows')}
                  className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-medium"
                >
                  {language === 'km' ? 'ឈុតយុទ្ធនាការ AI' : 'Launch Campaign Kits'}
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-slate-200 text-xs font-medium"
                >
                  {language === 'km' ? 'ចុះឈ្មោះ / ភ្ជាប់គណនី Kiri API' : 'Register / Link Kiri Account'}
                </button>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-lg bg-[#1F2536] border border-[#2D354C] flex items-center justify-center text-indigo-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  {language === 'km' ? 'ចាប់ផ្តើមជាមួយគណនីរបស់អ្នក' : 'Sign in to Kiri AI Studio'}
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {language === 'km'
                    ? 'ចុះឈ្មោះតាម API ផ្ទាល់ខ្លួនដើម្បីទទួលបាន 250 AI Credits ឥតគិតថ្លៃ និងរក្សាទុកប្រវត្តិការងារ។'
                    : 'Register via your Modular REST API to receive 250 starter AI Credits and save every generated asset.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="min-h-[44px] px-3 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-medium"
                >
                  {language === 'km' ? 'ចុះឈ្មោះថ្មី' : 'Register'}
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="min-h-[44px] px-3 py-2.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-slate-200 text-xs font-medium"
                >
                  {dict.cta.signIn}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {paySuccess && (
        <div className="px-4 py-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
          {paySuccess}
        </div>
      )}

      {/* 4. Quick AI Tools (All 7 Suites) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">{dict.home.quickTools}</h2>
          <button
            type="button"
            onClick={() => setActiveTab('tools')}
            className="text-xs text-indigo-400 hover:text-indigo-300"
          >
            {language === 'km' ? 'មើលទាំងអស់' : 'View all'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {QUICK_TOOLS.map((item) => {
            const Icon = item.icon;
            const info = dict.tools[item.id];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openTool(item.id)}
                className="bg-[#161A23] border border-[#262C3D] hover:border-indigo-500/60 rounded-xl p-4 text-left flex flex-col gap-3 transition-colors group"
              >
                <div className="w-9 h-9 rounded-lg bg-[#1F2536] border border-[#2D354C] flex items-center justify-center text-indigo-400 group-hover:text-indigo-300">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">{info.title}</div>
                  <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                    {info.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. Recent Projects & 6. Recent Generations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Projects */}
        <div className="lg:col-span-5 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">{dict.home.recentProjects}</h2>
            <button
              type="button"
              onClick={() => setShowNewProject(true)}
              className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {dict.home.newProject}
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <FolderPlus className="w-7 h-7 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400 max-w-xs mx-auto">{dict.home.noProjects}</p>
            </div>
          ) : (
            <div className="divide-y divide-[#262C3D]">
              {projects.slice(0, 5).map((proj) => (
                <div
                  key={proj.id}
                  onClick={() => setActiveTab('history')}
                  className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#1B202C] -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{proj.title}</div>
                    <div className="text-xs text-slate-400 truncate">
                      {dict.personas[proj.category].label} · {proj.status}
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Generations */}
        <div className="lg:col-span-7 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">{dict.home.recentGenerations}</h2>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="text-xs text-indigo-400 hover:text-indigo-300"
            >
              {dict.nav.history}
            </button>
          </div>

          {generations.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl overflow-hidden">
                <img
                  src={SAMPLE_MEDIA_ASSETS.tiktok}
                  alt="TikTok Creator Studio Preset"
                  referrerPolicy="no-referrer"
                  className="w-full h-36 object-cover"
                />
                <div className="p-3">
                  <div className="text-xs font-medium text-white">TikTok Creator Kit</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    9:16 Visual · Khmer Voiceover · Script
                  </div>
                </div>
              </div>
              <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl overflow-hidden">
                <img
                  src={SAMPLE_MEDIA_ASSETS.product}
                  alt="Small Business Product Preset"
                  referrerPolicy="no-referrer"
                  className="w-full h-36 object-cover"
                />
                <div className="p-3">
                  <div className="text-xs font-medium text-white">Business Product Studio</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Commercial Ad Visual · Translation
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#262C3D]">
              {generations.slice(0, 5).map((gen) => (
                <div key={gen.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{gen.prompt}</div>
                    <div className="text-xs text-slate-400">
                      {gen.category} · {gen.model} ·{' '}
                      <span className="font-mono-tabular">{gen.creditsUsed} cr</span>
                    </div>
                  </div>
                  <span
                    className={`text-xs shrink-0 ${
                      gen.status === 'completed' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {gen.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 7. Featured AI Models */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-white">{dict.home.featuredModels}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {models.filter((m) => m.enabled).slice(0, 4).map((m) => (
            <div
              key={m.id}
              onClick={() => openTool(m.category)}
              className="bg-[#161A23] border border-[#262C3D] hover:border-indigo-500/60 rounded-xl p-4 space-y-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="text-indigo-400 font-medium">{m.badge}</span>
                <span className="font-mono-tabular text-slate-400">{m.creditCost} cr</span>
              </div>
              <div className="text-sm font-semibold text-white">{m.name}</div>
              <p className="text-xs text-slate-400 leading-relaxed">{m.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Upgrade Plan */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-white">{dict.home.upgradePlan}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const isCurrent = userProfile?.plan === plan.id;
            return (
              <div
                key={plan.id}
                className={`bg-[#161A23] border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                  plan.id === 'pro' ? 'border-indigo-500/60' : 'border-[#262C3D]'
                }`}
              >
                <div className="space-y-3">
                  <div>
                    <div className="text-base font-semibold text-white">{plan.name}</div>
                    <div className="text-xs text-slate-400">{plan.audience}</div>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-semibold text-white font-mono-tabular">
                      ${plan.monthlyPriceUsd}
                    </span>
                    <span className="text-xs text-slate-400">/ month</span>
                  </div>
                  <ul className="space-y-1.5 pt-2 border-t border-[#262C3D]">
                    {plan.features.map((f) => (
                      <li key={f} className="text-xs text-slate-300">
                        · {f}
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.id === 'free' ? (
                  <div className="text-xs text-slate-400 py-2">
                    {isCurrent ? 'Current Active Plan' : 'Included by default'}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => setUpgradeTarget(plan.id as 'pro' | 'business')}
                    className={`w-full min-h-[42px] px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isCurrent
                        ? 'bg-[#0F1219] border border-[#262C3D] text-slate-400'
                        : 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white'
                    }`}
                  >
                    {isCurrent ? 'Current Plan' : `Select ${plan.name}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* One-Time AI Credit Top-Up Packs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-white">
                {language === 'km' ? 'កញ្ចប់បន្ថែម 500 Credits' : 'Starter Credit Pack · +500 cr'}
              </div>
              <div className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                $5 USD · Instant top-up upon approval
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUpgradeTarget('credits_500')}
              className="px-4 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs font-medium text-indigo-300 whitespace-nowrap"
            >
              Buy $5
            </button>
          </div>
          <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-white">
                {language === 'km' ? 'កញ្ចប់បន្ថែម 2,000 Credits' : 'Creator Credit Pack · +2,000 cr'}
              </div>
              <div className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                $15 USD · Best value for video & music pipelines
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUpgradeTarget('credits_2000')}
              className="px-4 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs font-medium text-indigo-300 whitespace-nowrap"
            >
              Buy $15
            </button>
          </div>
        </div>
      </section>

      {/* New Project Modal */}
      {showNewProject && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateProject}
            className="w-full max-w-md bg-[#161A23] border border-[#262C3D] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">{dict.home.newProject}</h3>
              <button
                type="button"
                onClick={() => setShowNewProject(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Project Title</label>
              <input
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                required
                maxLength={140}
                placeholder="e.g., Khmer Coffee Campaign Q4"
                className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Category</label>
              <select
                value={projCategory}
                onChange={(e) => setProjCategory(e.target.value as PersonaType)}
                className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
              >
                <option value="tiktok">TikTok Creators</option>
                <option value="youtube">YouTubers</option>
                <option value="business">Small Businesses</option>
                <option value="general">General</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Description</label>
              <textarea
                value={projDesc}
                onChange={(e) => setProjDesc(e.target.value)}
                rows={3}
                maxLength={500}
                className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProject(false)}
                className="px-4 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] text-xs text-slate-300"
              >
                {dict.cta.cancel}
              </button>
              <button
                type="submit"
                disabled={creatingProj}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
              >
                {creatingProj ? 'Saving...' : dict.cta.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Upgrade / KHQR Automated Checkout Modal */}
      {upgradeTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#161A23] border border-[#262C3D] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                {upgradeTarget === 'credits_500'
                  ? 'Top-Up +500 AI Credits ($5)'
                  : upgradeTarget === 'credits_2000'
                  ? 'Top-Up +2,000 AI Credits ($15)'
                  : `Upgrade to ${upgradeTarget.toUpperCase()}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setUpgradeTarget(null);
                  setKhqrOrder(null);
                  setPayError(null);
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {khqrOrder ? (
              <div className="space-y-4">
                <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4 flex flex-col items-center gap-3 text-center">
                  <div className="w-full flex items-center justify-between text-xs">
                    <span className="font-semibold text-rose-400 inline-flex items-center gap-1.5">
                      <QrCode className="w-4 h-4" />
                      BAKONG KHQR
                    </span>
                    <span className="font-mono-tabular text-white font-semibold">
                      ${khqrOrder.amountUsd.toFixed(2)} · {(khqrOrder.amountKhr || 0).toLocaleString()} ៛
                    </span>
                  </div>

                  {khqrOrder.khqrQrSvg && (
                    <div className="bg-white p-2.5 rounded-xl">
                      <img
                        src={`data:image/svg+xml;utf8,${encodeURIComponent(khqrOrder.khqrQrSvg)}`}
                        alt="KHQR Payment QR Code"
                        className="w-48 h-48"
                      />
                    </div>
                  )}

                  <div className="w-full space-y-1 text-[11px] text-slate-400 font-mono-tabular">
                    <div>Ref: {khqrOrder.referenceCode}</div>
                    {khqrOrder.khqrMd5 && (
                      <div className="truncate">MD5: {khqrOrder.khqrMd5}</div>
                    )}
                  </div>

                  {khqrOrder.status === 'approved' ? (
                    <div className="w-full px-3 py-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-300 inline-flex items-center justify-center gap-2">
                      <CheckCircle2 className="w-4 h-4" />
                      {language === 'km'
                        ? `បានទូទាត់ជោគជ័យ (+${khqrOrder.creditsAdded} cr)`
                        : `Paid via KHQR Webhook (+${khqrOrder.creditsAdded} cr)`}
                    </div>
                  ) : (
                    <div className="w-full px-3 py-2 rounded-lg bg-indigo-950/40 border border-indigo-500/30 text-[11px] text-indigo-200 inline-flex items-center justify-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      {language === 'km'
                        ? 'កំពុងរង់ចាំការបញ្ជាក់ស្វ័យប្រវត្តិពី KHQR Webhook...'
                        : 'Waiting for automated KHQR webhook confirmation...'}
                    </div>
                  )}
                </div>

                {khqrOrder.khqrString && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(khqrOrder.khqrString || '');
                      setKhqrCopied(true);
                      setTimeout(() => setKhqrCopied(false), 2000);
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs text-slate-200 inline-flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {khqrCopied ? 'Copied KHQR Payload' : 'Copy KHQR EMVCo String'}
                  </button>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const refreshed = await pollPaymentStatus(khqrOrder.id);
                      if (refreshed) setKhqrOrder(refreshed);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] text-xs text-slate-200"
                  >
                    Check Status
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUpgradeTarget(null);
                      setKhqrOrder(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-indigo-600 text-xs font-medium text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleOrderSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Payment Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(e.target.value as 'aba_khqr' | 'telegram_stars' | 'card')
                    }
                    className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
                  >
                    <option value="aba_khqr">ABA / Bakong KHQR (Auto Webhook)</option>
                    <option value="telegram_stars">Telegram Stars</option>
                    <option value="card">Visa / Mastercard</option>
                  </select>
                </div>
                {payMethod !== 'aba_khqr' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      Transaction Reference (Optional)
                    </label>
                    <input
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="e.g., TXN-892104"
                      className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2.5 text-sm text-white"
                    />
                  </div>
                )}
                {payError && (
                  <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                    {payError}
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUpgradeTarget(null);
                      setPayError(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] text-xs text-slate-300"
                  >
                    {dict.cta.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={payBusy}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 disabled:opacity-50 text-xs font-medium text-white"
                  >
                    {payBusy
                      ? 'Generating...'
                      : payMethod === 'aba_khqr'
                      ? 'Generate KHQR Code'
                      : 'Submit Payment Order'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
