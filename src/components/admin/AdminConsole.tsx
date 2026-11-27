import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Coins,
  Cpu,
  CreditCard,
  Download,
  KeyRound,
  Layers,
  LayoutDashboard,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import {
  PlanType,
  StudioModelConfig,
  StudioPlanConfig,
  StudioPlatformSettings,
  StudioProviderConfig,
} from '../../types/studio';

type AdminSection =
  | 'overview'
  | 'users'
  | 'models'
  | 'providers'
  | 'keys'
  | 'generations'
  | 'credits'
  | 'subscriptions'
  | 'payments'
  | 'reports'
  | 'settings';

const ADMIN_MENU: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'models', label: 'AI Models', icon: Cpu },
  { id: 'providers', label: 'API Providers', icon: Server },
  { id: 'keys', label: 'API Keys', icon: KeyRound },
  { id: 'generations', label: 'Generations', icon: Layers },
  { id: 'credits', label: 'Credits', icon: Coins },
  { id: 'subscriptions', label: 'Subscriptions', icon: Activity },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AdminConsole({ onExitAdmin }: { onExitAdmin: () => void }) {
  const {
    currentUser,
    isAdmin,
    adminUsers,
    adminGenerations,
    adminPayments,
    adminLogs,
    adminCredentials,
    models,
    providers,
    plans,
    platformSettings,
    adminUpdateUser,
    adminSetAdminRole,
    adminReviewPayment,
    adminSimulateKhqrPayment,
    adminSaveStudioConfig,
    adminCreateCredential,
    adminRevokeCredential,
    storageStatus,
    deleteGeneration,
    getAuthHeaders,
  } = useStudio();

  const [section, setSection] = useState<AdminSection>('overview');
  const [editModels, setEditModels] = useState<StudioModelConfig[]>(models);
  const [editProviders, setEditProviders] = useState<StudioProviderConfig[]>(providers);
  const [editPlans, setEditPlans] = useState<StudioPlanConfig[]>(plans);
  const [editSettings, setEditSettings] = useState<StudioPlatformSettings>(platformSettings);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [grantUid, setGrantUid] = useState('');
  const [grantAmount, setGrantAmount] = useState(500);

  const [credLabel, setCredLabel] = useState('');
  const [credProvider, setCredProvider] = useState('Kiri Webhook Client');
  const [roleBusyUid, setRoleBusyUid] = useState<string | null>(null);
  const [tgStatus, setTgStatus] = useState<{
    configured: boolean;
    botName?: string;
    botUsername?: string;
    webhookUrl?: string;
    webhookActive: boolean;
    pendingUpdateCount: number;
    lastError?: string;
    miniAppUrl?: string;
  } | null>(null);
  const [tgBusy, setTgBusy] = useState(false);
  const [tgError, setTgError] = useState<string | null>(null);

  const loadTelegramStatus = async () => {
    setTgBusy(true);
    setTgError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/telegram/status', { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to query Telegram Bot API');
      setTgStatus(data);
    } catch (err) {
      setTgError(err instanceof Error ? err.message : 'Unable to check Telegram bot.');
    } finally {
      setTgBusy(false);
    }
  };

  const configureTelegramWebhook = async () => {
    setTgBusy(true);
    setTgError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/telegram/configure', {
        method: 'POST',
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to configure Telegram webhook');
      setTgStatus(data);
      notifySaved('Telegram Mini App webhook & menu button configured');
    } catch (err) {
      setTgError(err instanceof Error ? err.message : 'Webhook setup failed.');
    } finally {
      setTgBusy(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto bg-[#161A23] border border-[#262C3D] rounded-xl p-6 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-400 mx-auto" />
        <h2 className="text-base font-semibold text-white">Administrator Access Required</h2>
        <p className="text-xs text-slate-400">
          This separate Admin Console is restricted to verified administrators.
        </p>
        <button
          type="button"
          onClick={onExitAdmin}
          className="px-4 py-2 rounded-lg bg-indigo-600 text-xs font-medium text-white"
        >
          Return to User Studio
        </button>
      </div>
    );
  }

  const notifySaved = (msg: string) => {
    setSaveFeedback(msg);
    setTimeout(() => setSaveFeedback(null), 2600);
  };

  const totalRevenue = adminPayments
    .filter((p) => p.status === 'approved')
    .reduce((sum, p) => sum + p.amountUsd, 0);
  const totalCreditsPool = adminUsers.reduce((sum, u) => sum + u.credits, 0);
  const errorLogs = adminLogs.filter((l) => l.status === 'error');

  const categoryCounts = adminGenerations.reduce<Record<string, number>>((acc, g) => {
    acc[g.category] = (acc[g.category] || 0) + 1;
    return acc;
  }, {});

  const handleGrantCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = adminUsers.find((u) => u.uid === grantUid) || adminUsers[0];
    if (!target) return;
    await adminUpdateUser(target.uid, {
      credits: Math.max(0, target.credits + grantAmount),
    });
    notifySaved(`Updated ${target.displayName} credits`);
  };

  const handleCreateCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credLabel.trim()) return;
    const prefix = `kiri_live_${Math.random().toString(36).slice(2, 8)}****`;
    await adminCreateCredential({
      label: credLabel,
      provider: credProvider,
      maskedPrefix: prefix,
    });
    setCredLabel('');
    notifySaved('Scoped client token registered');
  };

  return (
    <div className="space-y-6">
      {/* Admin Header Strip */}
      <div className="bg-[#161A23] border border-[#262C3D] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-white">Kiri AI Studio — Admin Console</h1>
          <p className="text-xs text-slate-400">
            Separate system governance for users, models, providers, payments, and telemetry.
          </p>
        </div>
        <button
          type="button"
          onClick={onExitAdmin}
          className="px-4 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs font-medium text-slate-200 whitespace-nowrap"
        >
          Back to User Studio
        </button>
      </div>

      {saveFeedback && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
          {saveFeedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Admin Sidebar */}
        <aside className="lg:col-span-3 bg-[#161A23] border border-[#262C3D] rounded-xl p-3 space-y-1 h-fit">
          {ADMIN_MENU.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors ${
                  section === item.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-[#1E2433] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Admin Content Viewport */}
        <section className="lg:col-span-9 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-5">
          {/* 1. OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-5">
              <h2 className="text-base font-semibold text-white">System Overview</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4">
                  <div className="text-xs text-slate-400">Total Users</div>
                  <div className="mt-1 text-2xl font-semibold text-white font-mono-tabular">
                    {adminUsers.length}
                  </div>
                </div>
                <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4">
                  <div className="text-xs text-slate-400">Generations</div>
                  <div className="mt-1 text-2xl font-semibold text-white font-mono-tabular">
                    {adminGenerations.length}
                  </div>
                </div>
                <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4">
                  <div className="text-xs text-slate-400">Approved Revenue</div>
                  <div className="mt-1 text-2xl font-semibold text-emerald-400 font-mono-tabular">
                    ${totalRevenue}
                  </div>
                </div>
                <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4">
                  <div className="text-xs text-slate-400">API Errors</div>
                  <div className="mt-1 text-2xl font-semibold text-rose-400 font-mono-tabular">
                    {errorLogs.length}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <div className="text-xs font-medium text-slate-300">Generations by Modality</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {(['image', 'voice', 'tts', 'translation', 'video'] as const).map((cat) => (
                    <div
                      key={cat}
                      className="bg-[#0F1219] border border-[#262C3D] rounded-lg p-3"
                    >
                      <div className="text-xs text-slate-400 capitalize">{cat}</div>
                      <div className="text-lg font-semibold text-white font-mono-tabular mt-0.5">
                        {categoryCounts[cat] || 0}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. USERS */}
          {section === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">User Management</h2>
                {isAdmin && (
                  <span className="text-[11px] text-indigo-300 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Admin Role Delegation Enabled
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#262C3D] text-slate-400">
                      <th className="py-2 pr-3 font-medium">User</th>
                      <th className="py-2 pr-3 font-medium">Role</th>
                      <th className="py-2 pr-3 font-medium">Plan</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 text-right font-medium">Credits</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262C3D]">
                    {adminUsers.map((u) => {
                      const isSelfUser = u.uid === currentUser?.uid;
                      return (
                        <tr key={u.uid}>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-white">{u.displayName}</div>
                            <div className="text-[11px] text-slate-400">{u.email}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`text-xs font-medium uppercase ${
                                u.role === 'admin' ? 'text-indigo-300' : 'text-slate-400'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            <select
                              value={u.plan}
                              onChange={(e) =>
                                adminUpdateUser(u.uid, { plan: e.target.value as PlanType })
                              }
                              className="bg-[#0F1219] border border-[#262C3D] rounded px-2 py-1 text-xs text-slate-200"
                            >
                              <option value="free">free</option>
                              <option value="pro">pro</option>
                              <option value="business">business</option>
                            </select>
                          </td>
                          <td className="py-2.5 pr-3">
                            <button
                              type="button"
                              onClick={() =>
                                adminUpdateUser(u.uid, {
                                  status: u.status === 'active' ? 'suspended' : 'active',
                                })
                              }
                              className={`text-xs font-medium ${
                                u.status === 'active' ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {u.status}
                            </button>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono-tabular text-white">
                            {u.credits.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {isAdmin && (
                                <button
                                  type="button"
                                  disabled={isSelfUser || roleBusyUid === u.uid}
                                  onClick={async () => {
                                    setRoleBusyUid(u.uid);
                                    try {
                                      const makeAdmin = u.role !== 'admin';
                                      await adminSetAdminRole(u, makeAdmin);
                                      notifySaved(
                                        makeAdmin
                                          ? `Promoted ${u.displayName} to Admin`
                                          : `Revoked Admin role from ${u.displayName}`
                                      );
                                    } finally {
                                      setRoleBusyUid(null);
                                    }
                                  }}
                                  className={`px-2.5 py-1 rounded border text-[11px] disabled:opacity-40 ${
                                    u.role === 'admin'
                                      ? 'bg-rose-950/40 border-rose-500/40 text-rose-300 hover:border-rose-400'
                                      : 'bg-[#0F1219] border-[#262C3D] text-slate-200 hover:border-indigo-500'
                                  }`}
                                >
                                  {u.role === 'admin' ? 'Revoke Admin' : 'Promote Admin'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  adminUpdateUser(u.uid, { credits: u.credits + 250 })
                                }
                                className="px-2.5 py-1 rounded bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-[11px] text-indigo-300"
                              >
                                +250 cr
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. AI MODELS */}
          {section === 'models' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">AI Models Catalog</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await adminSaveStudioConfig('models', { items: editModels });
                    notifySaved('AI models saved');
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                >
                  Save Changes
                </button>
              </div>
              <div className="divide-y divide-[#262C3D]">
                {editModels.map((m, idx) => (
                  <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">{m.name}</div>
                      <div className="text-xs text-slate-400 font-mono-tabular">
                        {m.id} · {m.category}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={m.creditCost}
                        onChange={(e) => {
                          const next = [...editModels];
                          next[idx] = { ...m, creditCost: Number(e.target.value) || 0 };
                          setEditModels(next);
                        }}
                        className="w-20 bg-[#0F1219] border border-[#262C3D] rounded px-2 py-1 text-xs text-white font-mono-tabular"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...editModels];
                          next[idx] = { ...m, enabled: !m.enabled };
                          setEditModels(next);
                        }}
                        className={`px-3 py-1 rounded text-xs font-medium ${
                          m.enabled
                            ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                            : 'bg-[#0F1219] border border-[#262C3D] text-slate-400'
                        }`}
                      >
                        {m.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. API PROVIDERS */}
          {section === 'providers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">API Providers</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await adminSaveStudioConfig('providers', { items: editProviders });
                    notifySaved('Providers updated');
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                >
                  Save Providers
                </button>
              </div>
              <div className="divide-y divide-[#262C3D]">
                {editProviders.map((p, idx) => (
                  <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">{p.name}</div>
                      <div className="text-xs text-slate-400 font-mono-tabular">{p.endpoint}</div>
                    </div>
                    <select
                      value={p.status}
                      onChange={(e) => {
                        const next = [...editProviders];
                        next[idx] = {
                          ...p,
                          status: e.target.value as StudioProviderConfig['status'],
                        };
                        setEditProviders(next);
                      }}
                      className="bg-[#0F1219] border border-[#262C3D] rounded px-3 py-1.5 text-xs text-white"
                    >
                      <option value="operational">operational</option>
                      <option value="degraded">degraded</option>
                      <option value="disabled">disabled</option>
                    </select>
                  </div>
                ))}
              </div>

              {/* Telegram Bot Webhook & Mini App Launch Setup */}
              <div className="mt-4 bg-[#0F1219] border border-[#262C3D] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Telegram Bot & Mini App Webhook Bridge
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Inspect bot identity and bind your HTTPS APP_URL as the Telegram Mini App Menu Button & /start webhook.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={tgBusy}
                      onClick={loadTelegramStatus}
                      className="px-3 py-1.5 rounded-lg bg-[#161A23] border border-[#262C3D] hover:border-slate-500 text-xs text-slate-200"
                    >
                      {tgBusy ? 'Checking...' : 'Check Bot Status'}
                    </button>
                    <button
                      type="button"
                      disabled={tgBusy}
                      onClick={configureTelegramWebhook}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                    >
                      Bind Webhook & Menu
                    </button>
                  </div>
                </div>

                {tgError && (
                  <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                    {tgError}
                  </div>
                )}

                {tgStatus && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                    <div className="bg-[#161A23] border border-[#262C3D] rounded-lg p-3">
                      <div className="text-slate-400">Bot Account</div>
                      <div className="text-white font-medium mt-0.5">
                        {tgStatus.configured
                          ? `${tgStatus.botName || 'Bot'} (@${tgStatus.botUsername || 'unknown'})`
                          : 'Not Configured'}
                      </div>
                    </div>
                    <div className="bg-[#161A23] border border-[#262C3D] rounded-lg p-3">
                      <div className="text-slate-400">Webhook Status</div>
                      <div
                        className={`font-medium mt-0.5 ${
                          tgStatus.webhookActive ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {tgStatus.webhookActive ? 'Active' : 'Not Bound Yet'}
                      </div>
                      {tgStatus.webhookUrl && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5 font-mono-tabular">
                          {tgStatus.webhookUrl}
                        </div>
                      )}
                    </div>
                    <div className="bg-[#161A23] border border-[#262C3D] rounded-lg p-3">
                      <div className="text-slate-400">Mini App URL</div>
                      <div className="text-slate-200 truncate mt-0.5 font-mono-tabular">
                        {tgStatus.miniAppUrl || 'Unset'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono-tabular">
                        Pending updates: {tgStatus.pendingUpdateCount}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. API KEYS / SCOPED CREDENTIALS */}
          {section === 'keys' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Client & Webhook Credentials Registry
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Manage scoped webhook token metadata. Core AI secrets remain managed in server environment Secrets.
                </p>
              </div>

              <form onSubmit={handleCreateCredential} className="flex flex-wrap gap-2">
                <input
                  value={credLabel}
                  onChange={(e) => setCredLabel(e.target.value)}
                  required
                  placeholder="Credential label (e.g., Telegram Bot Webhook)"
                  className="flex-1 min-w-[200px] bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-white"
                />
                <input
                  value={credProvider}
                  onChange={(e) => setCredProvider(e.target.value)}
                  required
                  className="w-48 bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                >
                  Register Token
                </button>
              </form>

              <div className="divide-y divide-[#262C3D]">
                {adminCredentials.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No client credentials registered yet.</p>
                ) : (
                  adminCredentials.map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-white">{c.label}</div>
                        <div className="text-xs text-slate-400 font-mono-tabular">
                          {c.provider} · {c.maskedPrefix}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`text-xs ${
                            c.status === 'active' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {c.status}
                        </span>
                        {c.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => adminRevokeCredential(c.id)}
                            className="px-2.5 py-1 rounded bg-[#0F1219] border border-[#262C3D] text-xs text-rose-300 hover:border-rose-500"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 6. GENERATIONS */}
          {section === 'generations' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-white">Generations Audit</h2>
              <div className="divide-y divide-[#262C3D]">
                {adminGenerations.slice(0, 30).map((g) => (
                  <div key={g.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{g.prompt}</div>
                      <div className="text-xs text-slate-400">
                        {g.category} · {g.model} · user {g.userId.slice(0, 8)} · {g.creditsUsed} cr
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteGeneration(g.id)}
                      className="p-2 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. CREDITS */}
          {section === 'credits' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">AI Credits Governance</h2>
                <span className="text-xs font-mono-tabular text-indigo-300">
                  Total Pool: {totalCreditsPool.toLocaleString()} cr
                </span>
              </div>

              <form
                onSubmit={handleGrantCredits}
                className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <select
                  value={grantUid || adminUsers[0]?.uid || ''}
                  onChange={(e) => setGrantUid(e.target.value)}
                  className="bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {adminUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.credits} cr)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={grantAmount}
                  onChange={(e) => setGrantAmount(Number(e.target.value) || 0)}
                  className="bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-white font-mono-tabular"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                >
                  Adjust Credits
                </button>
              </form>
            </div>
          )}

          {/* 8. SUBSCRIPTIONS */}
          {section === 'subscriptions' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">Subscription Plans</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await adminSaveStudioConfig('plans', { items: editPlans });
                    notifySaved('Subscription plans saved');
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                >
                  Save Plans
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {editPlans.map((plan, idx) => (
                  <div
                    key={plan.id}
                    className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4 space-y-3"
                  >
                    <div className="text-sm font-semibold text-white">{plan.name}</div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400">Monthly Price (USD)</label>
                      <input
                        type="number"
                        value={plan.monthlyPriceUsd}
                        onChange={(e) => {
                          const next = [...editPlans];
                          next[idx] = { ...plan, monthlyPriceUsd: Number(e.target.value) || 0 };
                          setEditPlans(next);
                        }}
                        className="w-full bg-[#0B0D12] border border-[#262C3D] rounded px-2.5 py-1.5 text-xs text-white font-mono-tabular"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400">Monthly Credits</label>
                      <input
                        type="number"
                        value={plan.monthlyCredits}
                        onChange={(e) => {
                          const next = [...editPlans];
                          next[idx] = { ...plan, monthlyCredits: Number(e.target.value) || 0 };
                          setEditPlans(next);
                        }}
                        className="w-full bg-[#0B0D12] border border-[#262C3D] rounded px-2.5 py-1.5 text-xs text-white font-mono-tabular"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. PAYMENTS */}
          {section === 'payments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">Payments & KHQR Webhook</h2>
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    storageStatus?.khqrWebhookConfigured
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      : 'bg-amber-950/50 border-amber-500/40 text-amber-300'
                  }`}
                >
                  {storageStatus?.khqrWebhookConfigured
                    ? 'KHQR_WEBHOOK_SECRET Active'
                    : 'Set KHQR_WEBHOOK_SECRET in Secrets for Live Bank Callbacks'}
                </span>
              </div>

              <div className="bg-[#0F1219] border border-[#262C3D] rounded-lg p-3.5 text-xs space-y-1">
                <div className="text-slate-300 font-medium">
                  Webhook URL: <span className="font-mono-tabular text-indigo-300">POST /api/webhooks/khqr</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Verifies HMAC-SHA256 (<span className="font-mono-tabular">X-KHQR-Signature</span> +{' '}
                  <span className="font-mono-tabular">X-KHQR-Timestamp</span>), matches MD5/reference, and prevents duplicate crediting.
                </div>
              </div>

              {adminPayments.length === 0 ? (
                <p className="text-xs text-slate-500">No payment orders submitted yet.</p>
              ) : (
                <div className="divide-y divide-[#262C3D]">
                  {adminPayments.map((order) => (
                    <div
                      key={order.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-medium text-white">
                          {order.userEmail} · {order.planId.toUpperCase()}
                        </div>
                        <div className="text-xs text-slate-400 font-mono-tabular">
                          ${order.amountUsd} · +{order.creditsAdded} cr · {order.paymentMethod} ·{' '}
                          {order.referenceCode || order.id}
                          {order.gatewayTxId ? ` · tx:${order.gatewayTxId}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {order.status === 'pending' ? (
                          <>
                            {order.paymentMethod === 'aba_khqr' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminSimulateKhqrPayment(order);
                                  notifySaved('Simulated KHQR webhook settlement');
                                }}
                                className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                              >
                                Simulate KHQR Paid
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => adminReviewPayment(order, 'approved')}
                              className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => adminReviewPayment(order, 'rejected')}
                              className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span
                            className={`text-xs font-medium ${
                              order.status === 'approved' ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {order.status}
                            {order.settlementSource ? ` (${order.settlementSource})` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 10. REPORTS */}
          {section === 'reports' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">Usage & Telemetry Reports</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={adminLogs.length === 0}
                    onClick={() => {
                      const escapeCsv = (val: unknown) => {
                        const str = String(val ?? '');
                        return str.includes(',') || str.includes('"') || str.includes('\n')
                          ? `"${str.replace(/"/g, '""')}"`
                          : str;
                      };
                      const header = [
                        'id',
                        'userId',
                        'endpoint',
                        'category',
                        'model',
                        'status',
                        'statusCode',
                        'latencyMs',
                        'creditsUsed',
                        'errorMessage',
                      ];
                      const rows = adminLogs.map((l) =>
                        [
                          l.id,
                          l.userId,
                          l.endpoint,
                          l.category,
                          l.model,
                          l.status,
                          l.statusCode,
                          l.latencyMs,
                          l.creditsUsed,
                          l.errorMessage || '',
                        ]
                          .map(escapeCsv)
                          .join(',')
                      );
                      const blob = new Blob([[header.join(','), ...rows].join('\n')], {
                        type: 'text/csv;charset=utf-8;',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `kiri-admin-logs-${Date.now()}.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 disabled:opacity-40 text-xs text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    disabled={adminLogs.length === 0}
                    onClick={() => {
                      const payload = {
                        exportedAt: new Date().toISOString(),
                        totalLogs: adminLogs.length,
                        modalityBreakdown: categoryCounts,
                        logs: adminLogs,
                      };
                      const blob = new Blob([JSON.stringify(payload, null, 2)], {
                        type: 'application/json',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `kiri-admin-report-${Date.now()}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 disabled:opacity-40 text-xs text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                </div>
              </div>

              {/* Modality Breakdown Bar List */}
              <div className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">Modality Breakdown</span>
                  <span className="font-mono-tabular text-slate-400">
                    {adminGenerations.length} total generations
                  </span>
                </div>
                {(() => {
                  const modalities = (
                    ['image', 'voice', 'tts', 'translation', 'video', 'chat'] as const
                  ).map((cat) => ({ cat, count: categoryCounts[cat] || 0 }));
                  const maxVal = Math.max(1, ...modalities.map((m) => m.count));
                  return (
                    <div className="space-y-2">
                      {modalities.map((m) => (
                        <div key={m.cat} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-300 capitalize">{m.cat}</span>
                            <span className="font-mono-tabular text-indigo-300">{m.count}</span>
                          </div>
                          <div className="h-1.5 w-full rounded bg-[#161A23] overflow-hidden">
                            <div
                              className="h-full rounded bg-gradient-to-r from-indigo-600 to-blue-500"
                              style={{
                                width: `${m.count > 0 ? Math.max(6, Math.round((m.count / maxVal) * 100)) : 0}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#262C3D] text-slate-400">
                      <th className="py-2 pr-3 font-medium">Endpoint</th>
                      <th className="py-2 pr-3 font-medium">Model</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 text-right font-medium">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262C3D]">
                    {adminLogs.slice(0, 30).map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 pr-3 font-mono-tabular text-slate-200">{l.endpoint}</td>
                        <td className="py-2 pr-3 font-mono-tabular text-slate-300">{l.model}</td>
                        <td
                          className={`py-2 pr-3 font-mono-tabular ${
                            l.status === 'success' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {l.statusCode}
                        </td>
                        <td className="py-2 text-right font-mono-tabular text-slate-300">
                          {l.latencyMs} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 11. SETTINGS */}
          {section === 'settings' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">Platform Settings</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await adminSaveStudioConfig('settings', {
                      settingsMap: { ...editSettings },
                    });
                    notifySaved('Platform settings saved');
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                >
                  Save Settings
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Starter Free Credits</label>
                  <input
                    type="number"
                    value={editSettings.starterCredits}
                    onChange={(e) =>
                      setEditSettings({
                        ...editSettings,
                        starterCredits: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-sm text-white font-mono-tabular"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Max Prompt Length</label>
                  <input
                    type="number"
                    value={editSettings.maxPromptLength}
                    onChange={(e) =>
                      setEditSettings({
                        ...editSettings,
                        maxPromptLength: Number(e.target.value) || 4000,
                      })
                    }
                    className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-sm text-white font-mono-tabular"
                  />
                </div>
                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editSettings.allowTelegramAuth}
                    onChange={(e) =>
                      setEditSettings({ ...editSettings, allowTelegramAuth: e.target.checked })
                    }
                    className="accent-indigo-500"
                  />
                  Allow Telegram Mini App initData Auth
                </label>
                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editSettings.maintenanceMode}
                    onChange={(e) =>
                      setEditSettings({ ...editSettings, maintenanceMode: e.target.checked })
                    }
                    className="accent-indigo-500"
                  />
                  Enable Maintenance Mode
                </label>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
