import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_MODELS,
  DEFAULT_PLANS,
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PROVIDERS,
} from '../lib/studioDefaults';
import { initTelegramMiniApp, TelegramWebAppUser, triggerTelegramHaptic } from '../lib/telegram';
import {
  AdminCredential,
  ApiLogRecord,
  ChatMessage,
  ChatSession,
  CloudStorageStatus,
  CreateToolTab,
  GenerationRecord,
  Language,
  MediaVaultFile,
  NavTab,
  PaymentOrder,
  PersonaType,
  PlanType,
  ProjectItem,
  StudioModelConfig,
  StudioPlanConfig,
  StudioPlatformSettings,
  StudioProviderConfig,
  UserProfile,
} from '../types/studio';

interface ToolPrefillPayload {
  tool: CreateToolTab;
  text: string;
  seq: number;
}

interface ApiResponseEnvelope<T> {
  success: boolean;
  message?: string;
  data?: T;
  details?: Array<{ path?: string; message?: string }>;
}

interface StudioContextValue {
  currentUser: UserProfile | null;
  userProfile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  adminClaimed: boolean;
  canCreate: boolean;
  availableCredits: number;
  language: Language;
  setLanguage: (lang: Language) => void;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  activeTool: CreateToolTab;
  setActiveTool: (tool: CreateToolTab) => void;
  openTool: (tool: CreateToolTab) => void;
  toolPrefill: ToolPrefillPayload | null;
  sendToTool: (tool: CreateToolTab, text: string) => void;
  clearToolPrefill: () => void;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register';
  openAuthModal: (mode?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  telegramState: {
    isTelegramEnv: boolean;
    initData: string;
    unsafeUser?: TelegramWebAppUser;
    platform: string;
    verifiedToken: string | null;
    verificationError: string | null;
  };
  loginWithApi: (input: { email: string; password: string }) => Promise<void>;
  registerWithApi: (input: { name: string; email: string; password: string }) => Promise<void>;
  verifyTelegramSession: () => Promise<void>;
  logout: () => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  projects: ProjectItem[];
  chats: ChatSession[];
  generations: GenerationRecord[];
  apiLogs: ApiLogRecord[];
  payments: PaymentOrder[];
  vaultFiles: MediaVaultFile[];
  storageStatus: CloudStorageStatus | null;
  models: StudioModelConfig[];
  providers: StudioProviderConfig[];
  plans: StudioPlanConfig[];
  platformSettings: StudioPlatformSettings;
  // Admin datasets
  adminUsers: UserProfile[];
  adminGenerations: GenerationRecord[];
  adminPayments: PaymentOrder[];
  adminLogs: ApiLogRecord[];
  adminCredentials: AdminCredential[];
  // Mutations
  updateProfileFields: (
    updates: Partial<
      Pick<
        UserProfile,
        'displayName' | 'username' | 'bio' | 'avatarUrl' | 'persona' | 'preferredLang' | 'telegramUsername'
      >
    >
  ) => Promise<void>;
  claimAdmin: (passcode: string) => Promise<void>;
  createProject: (input: {
    title: string;
    description?: string;
    category: PersonaType;
  }) => Promise<string>;
  deleteProject: (projectId: string) => Promise<void>;
  createChat: (input: {
    title: string;
    model: string;
    mode: ChatSession['mode'];
  }) => Promise<ChatSession>;
  deleteChat: (chatId: string) => Promise<void>;
  fetchChatMessages: (chatId: string) => Promise<ChatMessage[]>;
  appendChatTurn: (
    chatId: string,
    input: {
      userContent?: string;
      assistantContent?: string;
      model: string;
      mode: ChatSession['mode'];
      creditsUsed?: number;
    }
  ) => Promise<ChatMessage[]>;
  deleteGeneration: (generationId: string) => Promise<void>;
  assignGenerationToProject: (generationId: string, newProjectId: string) => Promise<void>;
  recordGenerationAndLog: (input: {
    category: GenerationRecord['category'];
    toolType: string;
    model: string;
    prompt: string;
    outputText?: string;
    mediaUrl?: string;
    aspectRatio?: string;
    languagePair?: string;
    creditsUsed: number;
    status: 'completed' | 'failed';
    endpoint: string;
    statusCode: number;
    latencyMs: number;
    errorMessage?: string;
    projectId?: string;
  }) => Promise<void>;
  logApiCallOnly: (input: {
    provider: string;
    model: string;
    endpoint: string;
    category: string;
    statusCode: number;
    status: 'success' | 'error';
    latencyMs: number;
    creditsUsed: number;
    errorMessage?: string;
  }) => Promise<void>;
  submitPaymentOrder: (input: {
    planId: PaymentOrder['planId'];
    amountUsd: number;
    creditsAdded: number;
    paymentMethod: PaymentOrder['paymentMethod'];
    referenceCode?: string;
  }) => Promise<void>;
  createKhqrCheckout: (planId: PaymentOrder['planId']) => Promise<{
    order: PaymentOrder;
    khqrWebhookConfigured: boolean;
  }>;
  pollPaymentStatus: (orderId: string) => Promise<PaymentOrder | null>;
  refreshStorageVault: () => Promise<void>;
  uploadToCloudVault: (
    file: File,
    onProgress?: (pct: number) => void
  ) => Promise<MediaVaultFile>;
  getVaultFileUrl: (fileId: string, download?: boolean) => Promise<string>;
  deleteVaultFile: (fileId: string) => Promise<void>;
  // Admin mutations
  adminUpdateUser: (
    targetUid: string,
    updates: Partial<Pick<UserProfile, 'credits' | 'plan' | 'role' | 'status'>>
  ) => Promise<void>;
  adminSetAdminRole: (targetUser: UserProfile, makeAdmin: boolean) => Promise<void>;
  adminReviewPayment: (order: PaymentOrder, decision: 'approved' | 'rejected') => Promise<void>;
  adminSimulateKhqrPayment: (order: PaymentOrder) => Promise<void>;
  adminSaveStudioConfig: (
    id: 'models' | 'providers' | 'plans' | 'settings',
    payload: { items?: unknown[]; settingsMap?: Record<string, unknown> }
  ) => Promise<void>;
  adminCreateCredential: (input: {
    label: string;
    provider: string;
    maskedPrefix: string;
  }) => Promise<void>;
  adminRevokeCredential: (credId: string) => Promise<void>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatApiError<T>(payload: ApiResponseEnvelope<T> | null, fallback: string): string {
  if (!payload) return fallback;
  if (Array.isArray(payload.details) && payload.details.length > 0) {
    const first = payload.details[0];
    return `${first.path ? `${first.path}: ` : ''}${first.message || payload.message || fallback}`;
  }
  return payload.message || fallback;
}

export function StudioProvider({ children }: { children: React.ReactNode }) {
  // Custom API JWT token stored in React memory only (never localStorage/sessionStorage)
  const [apiToken, setApiToken] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminClaimed, setAdminClaimed] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  const [language, setLanguageState] = useState<Language>('km');
  const [activeTab, setActiveTabState] = useState<NavTab>('home');
  const [activeTool, setActiveTool] = useState<CreateToolTab>('chat');
  const [toolPrefill, setToolPrefill] = useState<ToolPrefillPayload | null>(null);

  const [telegramState, setTelegramState] = useState<StudioContextValue['telegramState']>({
    isTelegramEnv: false,
    initData: '',
    platform: 'web',
    verifiedToken: null,
    verificationError: null,
  });
  const [telegramSessionCredits, setTelegramSessionCredits] = useState(100);
  const [sessionGenerations, setSessionGenerations] = useState<GenerationRecord[]>([]);
  const [sessionApiLogs, setSessionApiLogs] = useState<ApiLogRecord[]>([]);

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [generations, setGenerations] = useState<GenerationRecord[]>([]);
  const [apiLogs, setApiLogs] = useState<ApiLogRecord[]>([]);
  const [payments, setPayments] = useState<PaymentOrder[]>([]);
  const [vaultFiles, setVaultFiles] = useState<MediaVaultFile[]>([]);
  const [storageStatus, setStorageStatus] = useState<CloudStorageStatus | null>(null);

  const [models, setModels] = useState<StudioModelConfig[]>(DEFAULT_MODELS);
  const [providers, setProviders] = useState<StudioProviderConfig[]>(DEFAULT_PROVIDERS);
  const [plans, setPlans] = useState<StudioPlanConfig[]>(DEFAULT_PLANS);
  const [platformSettings, setPlatformSettings] = useState<StudioPlatformSettings>(
    DEFAULT_PLATFORM_SETTINGS
  );

  // Admin datasets
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminGenerations, setAdminGenerations] = useState<GenerationRecord[]>([]);
  const [adminPayments, setAdminPayments] = useState<PaymentOrder[]>([]);
  const [adminLogs, setAdminLogs] = useState<ApiLogRecord[]>([]);
  const [adminCredentials, setAdminCredentials] = useState<AdminCredential[]>([]);

  const isAdmin = useMemo(() => {
    return Boolean(userProfile && userProfile.role === 'admin');
  }, [userProfile]);

  const canCreate = Boolean(userProfile || telegramState.verifiedToken);
  const availableCredits = userProfile
    ? userProfile.credits
    : telegramState.verifiedToken
    ? telegramSessionCredits
    : 0;

  const openAuthModal = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const setActiveTab = useCallback((tab: NavTab) => {
    triggerTelegramHaptic('light');
    setActiveTabState(tab);
  }, []);

  const openTool = useCallback((tool: CreateToolTab) => {
    triggerTelegramHaptic('light');
    setActiveTool(tool);
    setActiveTabState('create');
  }, []);

  const sendToTool = useCallback((tool: CreateToolTab, text: string) => {
    triggerTelegramHaptic('medium');
    setToolPrefill({ tool, text: text.trim(), seq: Date.now() });
    setActiveTool(tool);
    setActiveTabState('create');
  }, []);

  const clearToolPrefill = useCallback(() => {
    setToolPrefill(null);
  }, []);

  const verifyTelegramSession = useCallback(async () => {
    const tg = initTelegramMiniApp();
    if (!tg.isTelegramEnv || !tg.initData) return;

    try {
      const res = await fetch('/api/auth/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initData: tg.initData }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setTelegramState((prev) => ({
          ...prev,
          ...tg,
          verifiedToken: null,
          verificationError: data.error || 'Telegram HMAC verification failed.',
        }));
        return;
      }
      setTelegramState({
        ...tg,
        verifiedToken: data.token,
        verificationError: null,
      });
    } catch (err) {
      setTelegramState((prev) => ({
        ...prev,
        ...tg,
        verifiedToken: null,
        verificationError: err instanceof Error ? err.message : 'Telegram verification error',
      }));
    }
  }, []);

  const loadStudioBootstrap = useCallback(async (token: string) => {
    const res = await fetch('/api/studio/bootstrap', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error('Failed to load workspace profile');
    }
    const data = (await res.json()) as {
      profile: UserProfile;
      projects: ProjectItem[];
      chats: ChatSession[];
      generations: GenerationRecord[];
      apiLogs: ApiLogRecord[];
      payments: PaymentOrder[];
      adminClaimed: boolean;
      config: {
        models: StudioModelConfig[];
        providers: StudioProviderConfig[];
        plans: StudioPlanConfig[];
        settings: StudioPlatformSettings;
      };
    };

    setUserProfile(data.profile);
    setProjects(data.projects || []);
    setChats(data.chats || []);
    setGenerations(data.generations || []);
    setApiLogs(data.apiLogs || []);
    setPayments(data.payments || []);
    setAdminClaimed(Boolean(data.adminClaimed));
    if (data.profile.preferredLang === 'km' || data.profile.preferredLang === 'en') {
      setLanguageState(data.profile.preferredLang);
    }
    if (data.config) {
      setModels(data.config.models || DEFAULT_MODELS);
      setProviders(data.config.providers || DEFAULT_PROVIDERS);
      setPlans(data.config.plans || DEFAULT_PLANS);
      setPlatformSettings(data.config.settings || DEFAULT_PLATFORM_SETTINGS);
    }

    try {
      const [statusRes, filesRes] = await Promise.all([
        fetch('/api/studio/storage/status', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/studio/storage/files', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (statusRes.ok) {
        setStorageStatus((await statusRes.json()) as CloudStorageStatus);
      }
      if (filesRes.ok) {
        const filesData = (await filesRes.json()) as { files?: MediaVaultFile[] };
        setVaultFiles(filesData.files || []);
      }
    } catch {
      // Storage metadata optional
    }
  }, []);

  const loadAdminOverview = useCallback(async (token: string) => {
    const res = await fetch('/api/studio/admin/overview', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      users: UserProfile[];
      generations: GenerationRecord[];
      payments: PaymentOrder[];
      logs: ApiLogRecord[];
      credentials: AdminCredential[];
    };
    setAdminUsers(data.users || []);
    setAdminGenerations(data.generations || []);
    setAdminPayments(data.payments || []);
    setAdminLogs(data.logs || []);
    setAdminCredentials(data.credentials || []);
  }, []);

  // Boot: public config + Telegram Mini App init
  useEffect(() => {
    const tg = initTelegramMiniApp();
    setTelegramState((prev) => ({ ...prev, ...tg }));
    if (tg.isTelegramEnv && tg.initData) {
      void verifyTelegramSession();
    }

    (async () => {
      try {
        const res = await fetch('/api/studio/config');
        if (res.ok) {
          const data = (await res.json()) as {
            config?: {
              models: StudioModelConfig[];
              providers: StudioProviderConfig[];
              plans: StudioPlanConfig[];
              settings: StudioPlatformSettings;
            };
          };
          if (data.config) {
            setModels(data.config.models || DEFAULT_MODELS);
            setProviders(data.config.providers || DEFAULT_PROVIDERS);
            setPlans(data.config.plans || DEFAULT_PLANS);
            setPlatformSettings(data.config.settings || DEFAULT_PLATFORM_SETTINGS);
          }
        }
      } catch {
        // Keep defaults
      } finally {
        setAuthReady(true);
      }
    })();
  }, [verifyTelegramSession]);

  // Refresh admin overview automatically whenever an Admin logs in
  useEffect(() => {
    if (!apiToken || !isAdmin) {
      setAdminUsers([]);
      setAdminGenerations([]);
      setAdminPayments([]);
      setAdminLogs([]);
      setAdminCredentials([]);
      return;
    }
    void loadAdminOverview(apiToken);
  }, [apiToken, isAdmin, loadAdminOverview]);

  const loginWithApi = useCallback(
    async (input: { email: string; password: string }) => {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const payload = (await res.json().catch(() => null)) as ApiResponseEnvelope<{
        token: string;
        user: { id: string; name: string; email: string; role: 'user' | 'admin' };
      }> | null;
      if (!res.ok || !payload?.success || !payload.data?.token) {
        throw new Error(formatApiError(payload, 'Invalid email or password.'));
      }
      const token = payload.data.token;
      setApiToken(token);
      await loadStudioBootstrap(token);
    },
    [loadStudioBootstrap]
  );

  const registerWithApi = useCallback(
    async (input: { name: string; email: string; password: string }) => {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const payload = (await res.json().catch(() => null)) as ApiResponseEnvelope<{
        token: string;
        user: { id: string; name: string; email: string; role: 'user' | 'admin' };
      }> | null;
      if (!res.ok || !payload?.success || !payload.data?.token) {
        throw new Error(formatApiError(payload, 'Registration failed.'));
      }
      const token = payload.data.token;
      setApiToken(token);
      await loadStudioBootstrap(token);
    },
    [loadStudioBootstrap]
  );

  const logout = useCallback(async () => {
    setApiToken(null);
    setUserProfile(null);
    setProjects([]);
    setChats([]);
    setGenerations([]);
    setApiLogs([]);
    setPayments([]);
    setVaultFiles([]);
    setStorageStatus(null);
    setTelegramState((prev) => ({ ...prev, verifiedToken: null }));
    setActiveTab('home');
  }, [setActiveTab]);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (apiToken) {
      return { Authorization: `Bearer ${apiToken}` };
    }
    if (telegramState.verifiedToken) {
      return { Authorization: `Bearer ${telegramState.verifiedToken}` };
    }
    throw new Error('Please sign in first.');
  }, [apiToken, telegramState.verifiedToken]);

  const updateProfileFields = useCallback(
    async (
      updates: Partial<
        Pick<
          UserProfile,
          'displayName' | 'username' | 'bio' | 'avatarUrl' | 'persona' | 'preferredLang' | 'telegramUsername'
        >
      >
    ) => {
      if (!apiToken || !userProfile) return;

      // Sync core name/bio directly with /api/v1/users/:id
      if (updates.displayName !== undefined || updates.bio !== undefined) {
        const res = await fetch(`/api/v1/users/${encodeURIComponent(userProfile.uid)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiToken}`,
          },
          body: JSON.stringify({
            ...(updates.displayName !== undefined ? { name: updates.displayName.slice(0, 80) } : {}),
            ...(updates.bio !== undefined ? { bio: updates.bio.slice(0, 500) } : {}),
          }),
        });
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as ApiResponseEnvelope<unknown> | null;
          throw new Error(formatApiError(payload, 'Failed to update profile on /api/v1/users.'));
        }
      }

      // Sync Kiri Studio profile fields
      const studioRes = await fetch('/api/studio/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(updates),
      });
      if (studioRes.ok) {
        const data = (await studioRes.json()) as { profile: UserProfile };
        setUserProfile(data.profile);
      }
    },
    [apiToken, userProfile]
  );

  const claimAdmin = useCallback(
    async (passcode: string) => {
      if (!apiToken) throw new Error('Sign in required.');
      const res = await fetch('/api/studio/admin/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Admin claim failed.');
      }
      await loadStudioBootstrap(apiToken);
      await loadAdminOverview(apiToken);
    },
    [apiToken, loadStudioBootstrap, loadAdminOverview]
  );

  const setLanguage = useCallback(
    (lang: Language) => {
      setLanguageState(lang);
      if (apiToken && userProfile) {
        void updateProfileFields({ preferredLang: lang });
      }
    },
    [apiToken, userProfile, updateProfileFields]
  );

  const createProject = useCallback(
    async (input: { title: string; description?: string; category: PersonaType }) => {
      if (!apiToken) throw new Error('Sign in required.');
      const res = await fetch('/api/studio/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { project?: ProjectItem; error?: string };
      if (!res.ok || !data.project) throw new Error(data.error || 'Failed to create project');
      setProjects((prev) => [data.project!, ...prev]);
      return data.project.id;
    },
    [apiToken]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (!apiToken) return;
      const res = await fetch(`/api/studio/projects/${encodeURIComponent(projectId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${apiToken}` },
      });
      if (res.ok) {
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
      }
    },
    [apiToken]
  );

  const createChat = useCallback(
    async (input: { title: string; model: string; mode: ChatSession['mode'] }) => {
      if (!apiToken) throw new Error('Sign in required.');
      const res = await fetch('/api/studio/chats', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { chat?: ChatSession; error?: string };
      if (!res.ok || !data.chat) throw new Error(data.error || 'Failed to create conversation');
      setChats((prev) => [data.chat!, ...prev]);
      return data.chat;
    },
    [apiToken]
  );

  const deleteChat = useCallback(
    async (chatId: string) => {
      if (!apiToken) return;
      const res = await fetch(`/api/studio/chats/${encodeURIComponent(chatId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${apiToken}` },
      });
      if (res.ok) {
        setChats((prev) => prev.filter((c) => c.id !== chatId));
      }
    },
    [apiToken]
  );

  const fetchChatMessages = useCallback(
    async (chatId: string): Promise<ChatMessage[]> => {
      if (!apiToken) return [];
      const res = await fetch(`/api/studio/chats/${encodeURIComponent(chatId)}/messages`, {
        headers: { Authorization: `Bearer ${apiToken}` },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { messages?: ChatMessage[] };
      return data.messages || [];
    },
    [apiToken]
  );

  const appendChatTurn = useCallback(
    async (
      chatId: string,
      input: {
        userContent?: string;
        assistantContent?: string;
        model: string;
        mode: ChatSession['mode'];
        creditsUsed?: number;
      }
    ): Promise<ChatMessage[]> => {
      if (!apiToken) return [];
      const res = await fetch(`/api/studio/chats/${encodeURIComponent(chatId)}/turns`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(input),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        chat: ChatSession;
        messages: ChatMessage[];
        credits: number;
      };
      setChats((prev) => prev.map((c) => (c.id === chatId ? data.chat : c)));
      if (input.assistantContent) {
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                credits: data.credits,
                totalGenerations: prev.totalGenerations + 1,
              }
            : prev
        );
      }
      return data.messages;
    },
    [apiToken]
  );

  const deleteGeneration = useCallback(
    async (generationId: string) => {
      if (!apiToken) return;
      const res = await fetch(`/api/studio/generations/${encodeURIComponent(generationId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${apiToken}` },
      });
      if (res.ok) {
        setGenerations((prev) => prev.filter((g) => g.id !== generationId));
        setAdminGenerations((prev) => prev.filter((g) => g.id !== generationId));
      }
    },
    [apiToken]
  );

  const assignGenerationToProject = useCallback(
    async (generationId: string, newProjectId: string) => {
      if (!apiToken) return;
      const res = await fetch(
        `/api/studio/generations/${encodeURIComponent(generationId)}/project`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiToken}`,
          },
          body: JSON.stringify({ projectId: newProjectId }),
        }
      );
      if (res.ok) {
        await loadStudioBootstrap(apiToken);
      }
    },
    [apiToken, loadStudioBootstrap]
  );

  const logApiCallOnly = useCallback(
    async (input: {
      provider: string;
      model: string;
      endpoint: string;
      category: string;
      statusCode: number;
      status: 'success' | 'error';
      latencyMs: number;
      creditsUsed: number;
      errorMessage?: string;
    }) => {
      const logId = makeId('log');
      if (!apiToken) {
        if (telegramState.verifiedToken) {
          setSessionApiLogs((prev) => [
            {
              id: logId,
              userId: `tg_${telegramState.unsafeUser?.id || 'guest'}`,
              provider: input.provider.slice(0, 64),
              model: input.model.slice(0, 80),
              endpoint: input.endpoint.slice(0, 120),
              category: input.category.slice(0, 40),
              statusCode: Math.max(100, Math.min(599, Math.round(input.statusCode))),
              status: input.status,
              latencyMs: Math.max(0, Math.round(input.latencyMs)),
              creditsUsed: Math.max(0, Math.round(input.creditsUsed)),
              errorMessage: input.errorMessage?.slice(0, 500),
              createdAt: new Date().toISOString(),
            },
            ...prev.slice(0, 49),
          ]);
        }
        return;
      }

      const res = await fetch('/api/studio/logs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const data = (await res.json()) as { log: ApiLogRecord };
        setApiLogs((prev) => [data.log, ...prev.slice(0, 49)]);
      }
    },
    [apiToken, telegramState.verifiedToken, telegramState.unsafeUser]
  );

  const recordGenerationAndLog = useCallback(
    async (input: {
      category: GenerationRecord['category'];
      toolType: string;
      model: string;
      prompt: string;
      outputText?: string;
      mediaUrl?: string;
      aspectRatio?: string;
      languagePair?: string;
      creditsUsed: number;
      status: 'completed' | 'failed';
      endpoint: string;
      statusCode: number;
      latencyMs: number;
      errorMessage?: string;
      projectId?: string;
    }) => {
      const genId = makeId('gen');
      if (!apiToken || !userProfile) {
        if (telegramState.verifiedToken) {
          setSessionGenerations((prev) => [
            {
              id: genId,
              userId: `tg_${telegramState.unsafeUser?.id || 'guest'}`,
              category: input.category,
              toolType: input.toolType.slice(0, 64),
              model: input.model.slice(0, 80),
              prompt: input.prompt.slice(0, 8000),
              outputText: input.outputText?.slice(0, 40000),
              mediaUrl: input.mediaUrl?.slice(0, 120000),
              aspectRatio: input.aspectRatio?.slice(0, 16),
              languagePair: input.languagePair?.slice(0, 64),
              creditsUsed: Math.max(0, Math.round(input.creditsUsed)),
              status: input.status,
              createdAt: new Date().toISOString(),
            },
            ...prev.slice(0, 49),
          ]);
          await logApiCallOnly({
            provider: 'Google Gemini',
            model: input.model,
            endpoint: input.endpoint,
            category: input.category,
            statusCode: input.statusCode,
            status: input.status === 'completed' ? 'success' : 'error',
            latencyMs: input.latencyMs,
            creditsUsed: input.status === 'completed' ? input.creditsUsed : 0,
            errorMessage: input.errorMessage,
          });
          if (input.status === 'completed') {
            setTelegramSessionCredits((c) => Math.max(0, c - input.creditsUsed));
          }
        }
        return;
      }

      const res = await fetch('/api/studio/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          generation: GenerationRecord;
          log: ApiLogRecord;
          credits: number;
        };
        setGenerations((prev) => [data.generation, ...prev.slice(0, 59)]);
        setApiLogs((prev) => [data.log, ...prev.slice(0, 49)]);
        if (input.status === 'completed') {
          setUserProfile((prev) =>
            prev
              ? {
                  ...prev,
                  credits: data.credits,
                  totalGenerations: prev.totalGenerations + 1,
                }
              : prev
          );
          if (input.projectId) {
            setProjects((prev) =>
              prev.map((p) =>
                p.id === input.projectId ? { ...p, itemCount: (p.itemCount || 0) + 1 } : p
              )
            );
          }
        }
      }
    },
    [apiToken, userProfile, telegramState.verifiedToken, telegramState.unsafeUser, logApiCallOnly]
  );

  const submitPaymentOrder = useCallback(
    async (input: {
      planId: PaymentOrder['planId'];
      amountUsd: number;
      creditsAdded: number;
      paymentMethod: PaymentOrder['paymentMethod'];
      referenceCode?: string;
    }) => {
      if (!apiToken || !userProfile) throw new Error('Sign in required.');
      const res = await fetch('/api/studio/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { order?: PaymentOrder; error?: string };
      if (!res.ok || !data.order) throw new Error(data.error || 'Payment order failed.');
      setPayments((prev) => [data.order!, ...prev]);
    },
    [apiToken, userProfile]
  );

  const createKhqrCheckout = useCallback(
    async (planId: PaymentOrder['planId']) => {
      if (!apiToken || !userProfile) throw new Error('Sign in required.');
      const res = await fetch('/api/studio/payments/khqr/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify({ planId }),
      });
      const data = (await res.json()) as {
        order?: PaymentOrder;
        khqrWebhookConfigured?: boolean;
        error?: string;
      };
      if (!res.ok || !data.order) throw new Error(data.error || 'Unable to generate KHQR.');
      setPayments((prev) => [data.order!, ...prev]);
      return {
        order: data.order,
        khqrWebhookConfigured: Boolean(data.khqrWebhookConfigured),
      };
    },
    [apiToken, userProfile]
  );

  const pollPaymentStatus = useCallback(
    async (orderId: string): Promise<PaymentOrder | null> => {
      if (!apiToken) return null;
      const res = await fetch(`/api/studio/payments/${encodeURIComponent(orderId)}/status`, {
        headers: { Authorization: `Bearer ${apiToken}` },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        order: PaymentOrder;
        credits: number;
        plan: PlanType;
      };
      setPayments((prev) => prev.map((p) => (p.id === orderId ? data.order : p)));
      if (data.order.status === 'approved') {
        setUserProfile((prev) =>
          prev ? { ...prev, credits: data.credits, plan: data.plan } : prev
        );
      }
      return data.order;
    },
    [apiToken]
  );

  const refreshStorageVault = useCallback(async () => {
    if (!apiToken) return;
    const [statusRes, filesRes] = await Promise.all([
      fetch('/api/studio/storage/status', { headers: { Authorization: `Bearer ${apiToken}` } }),
      fetch('/api/studio/storage/files', { headers: { Authorization: `Bearer ${apiToken}` } }),
    ]);
    if (statusRes.ok) {
      setStorageStatus((await statusRes.json()) as CloudStorageStatus);
    }
    if (filesRes.ok) {
      const data = (await filesRes.json()) as { files?: MediaVaultFile[] };
      setVaultFiles(data.files || []);
    }
  }, [apiToken]);

  const uploadToCloudVault = useCallback(
    async (file: File, onProgress?: (pct: number) => void): Promise<MediaVaultFile> => {
      if (!apiToken || !userProfile) throw new Error('Sign in required.');
      const contentType = file.type || 'application/octet-stream';
      const initRes = await fetch('/api/studio/storage/upload-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify({
          fileName: file.name,
          contentType,
          sizeBytes: file.size,
        }),
      });
      const initData = (await initRes.json()) as {
        mode?: 'r2-presigned' | 'local-fallback';
        file?: MediaVaultFile;
        uploadUrl?: string;
        requiredHeaders?: Record<string, string>;
        error?: string;
      };
      if (!initRes.ok || !initData.file || !initData.uploadUrl) {
        throw new Error(initData.error || 'Unable to initiate upload.');
      }

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', initData.uploadUrl!);
        if (initData.mode === 'local-fallback') {
          xhr.setRequestHeader('Authorization', `Bearer ${apiToken}`);
        }
        xhr.setRequestHeader('Content-Type', contentType);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && onProgress) {
            onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`Upload failed (HTTP ${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error('Network error during media upload.'));
        xhr.send(file);
      });

      const completeRes = await fetch(
        `/api/studio/storage/${encodeURIComponent(initData.file.id)}/complete`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiToken}` },
        }
      );
      const completeData = (await completeRes.json()) as { file?: MediaVaultFile; error?: string };
      if (!completeRes.ok || !completeData.file) {
        throw new Error(completeData.error || 'Failed to finalize upload.');
      }
      if (onProgress) onProgress(100);
      setVaultFiles((prev) => [completeData.file!, ...prev.filter((f) => f.id !== completeData.file!.id)]);
      return completeData.file;
    },
    [apiToken, userProfile]
  );

  const getVaultFileUrl = useCallback(
    async (fileId: string, download = false): Promise<string> => {
      if (!apiToken) throw new Error('Sign in required.');
      const res = await fetch(
        `/api/studio/storage/${encodeURIComponent(fileId)}/url${download ? '?download=1' : ''}`,
        { headers: { Authorization: `Bearer ${apiToken}` } }
      );
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || 'Unable to generate media URL.');
      return data.url;
    },
    [apiToken]
  );

  const deleteVaultFile = useCallback(
    async (fileId: string) => {
      if (!apiToken) return;
      const res = await fetch(`/api/studio/storage/${encodeURIComponent(fileId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${apiToken}` },
      });
      if (res.ok) {
        setVaultFiles((prev) => prev.filter((f) => f.id !== fileId));
      }
    },
    [apiToken]
  );

  const adminUpdateUser = useCallback(
    async (
      targetUid: string,
      updates: Partial<Pick<UserProfile, 'credits' | 'plan' | 'role' | 'status'>>
    ) => {
      if (!apiToken) return;
      const res = await fetch(`/api/studio/admin/users/${encodeURIComponent(targetUid)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const data = (await res.json()) as { user: UserProfile };
        setAdminUsers((prev) => prev.map((u) => (u.uid === targetUid ? data.user : u)));
        if (userProfile?.uid === targetUid) {
          setUserProfile(data.user);
        }
      }
    },
    [apiToken, userProfile?.uid]
  );

  const adminSetAdminRole = useCallback(
    async (targetUser: UserProfile, makeAdmin: boolean) => {
      await adminUpdateUser(targetUser.uid, { role: makeAdmin ? 'admin' : 'user' });
    },
    [adminUpdateUser]
  );

  const adminReviewPayment = useCallback(
    async (order: PaymentOrder, decision: 'approved' | 'rejected') => {
      if (!apiToken) return;
      const res = await fetch(
        `/api/studio/admin/payments/${encodeURIComponent(order.id)}/review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiToken}`,
          },
          body: JSON.stringify({ decision }),
        }
      );
      if (res.ok) {
        await loadAdminOverview(apiToken);
        await loadStudioBootstrap(apiToken);
      }
    },
    [apiToken, loadAdminOverview, loadStudioBootstrap]
  );

  const adminSimulateKhqrPayment = useCallback(
    async (order: PaymentOrder) => {
      if (!apiToken) return;
      const res = await fetch(
        `/api/studio/admin/payments/${encodeURIComponent(order.id)}/simulate-khqr`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiToken}` },
        }
      );
      if (res.ok) {
        await loadAdminOverview(apiToken);
        await loadStudioBootstrap(apiToken);
      }
    },
    [apiToken, loadAdminOverview, loadStudioBootstrap]
  );

  const adminSaveStudioConfig = useCallback(
    async (
      id: 'models' | 'providers' | 'plans' | 'settings',
      payload: { items?: unknown[]; settingsMap?: Record<string, unknown> }
    ) => {
      if (!apiToken) return;
      const res = await fetch(`/api/studio/admin/config/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          config: {
            models: StudioModelConfig[];
            providers: StudioProviderConfig[];
            plans: StudioPlanConfig[];
            settings: StudioPlatformSettings;
          };
        };
        setModels(data.config.models);
        setProviders(data.config.providers);
        setPlans(data.config.plans);
        setPlatformSettings(data.config.settings);
      }
    },
    [apiToken]
  );

  const adminCreateCredential = useCallback(
    async (input: { label: string; provider: string; maskedPrefix: string }) => {
      if (!apiToken) return;
      const res = await fetch('/api/studio/admin/credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const data = (await res.json()) as { credential: AdminCredential };
        setAdminCredentials((prev) => [data.credential, ...prev]);
      }
    },
    [apiToken]
  );

  const adminRevokeCredential = useCallback(
    async (credId: string) => {
      if (!apiToken) return;
      const res = await fetch(
        `/api/studio/admin/credentials/${encodeURIComponent(credId)}/revoke`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiToken}` },
        }
      );
      if (res.ok) {
        setAdminCredentials((prev) =>
          prev.map((c) => (c.id === credId ? { ...c, status: 'revoked' } : c))
        );
      }
    },
    [apiToken]
  );

  const effectiveGenerations = userProfile ? generations : sessionGenerations;
  const effectiveApiLogs = userProfile ? apiLogs : sessionApiLogs;

  const value: StudioContextValue = {
    currentUser: userProfile,
    userProfile,
    authReady,
    isAdmin,
    adminClaimed,
    canCreate,
    availableCredits,
    language,
    setLanguage,
    activeTab,
    setActiveTab,
    activeTool,
    setActiveTool,
    openTool,
    toolPrefill,
    sendToTool,
    clearToolPrefill,
    authModalOpen,
    authModalMode,
    openAuthModal,
    closeAuthModal,
    telegramState,
    loginWithApi,
    registerWithApi,
    verifyTelegramSession,
    logout,
    getAuthHeaders,
    projects,
    chats,
    generations: effectiveGenerations,
    apiLogs: effectiveApiLogs,
    payments,
    vaultFiles,
    storageStatus,
    models,
    providers,
    plans,
    platformSettings,
    adminUsers,
    adminGenerations,
    adminPayments,
    adminLogs,
    adminCredentials,
    updateProfileFields,
    claimAdmin,
    createProject,
    deleteProject,
    createChat,
    deleteChat,
    fetchChatMessages,
    appendChatTurn,
    deleteGeneration,
    assignGenerationToProject,
    recordGenerationAndLog,
    logApiCallOnly,
    submitPaymentOrder,
    createKhqrCheckout,
    pollPaymentStatus,
    refreshStorageVault,
    uploadToCloudVault,
    getVaultFileUrl,
    deleteVaultFile,
    adminUpdateUser,
    adminSetAdminRole,
    adminReviewPayment,
    adminSimulateKhqrPayment,
    adminSaveStudioConfig,
    adminCreateCredential,
    adminRevokeCredential,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
}
