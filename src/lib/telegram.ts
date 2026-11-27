export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export interface TelegramBackButton {
  isVisible: boolean;
  show: () => void;
  hide: () => void;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: {
    user?: TelegramWebAppUser;
    auth_date?: number;
    hash?: string;
  };
  platform: string;
  colorScheme: 'light' | 'dark';
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  BackButton?: TelegramBackButton;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy') => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function initTelegramMiniApp(): {
  isTelegramEnv: boolean;
  initData: string;
  unsafeUser?: TelegramWebAppUser;
  platform: string;
} {
  const tg = getTelegramWebApp();
  if (!tg || !tg.initData) {
    return {
      isTelegramEnv: false,
      initData: '',
      platform: 'web',
    };
  }

  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#0B0D12');
    tg.setBackgroundColor?.('#0B0D12');
  } catch {
    // Ignore outside Telegram client
  }

  return {
    isTelegramEnv: Boolean(tg.initData),
    initData: tg.initData,
    unsafeUser: tg.initDataUnsafe?.user,
    platform: tg.platform || 'telegram',
  };
}

export function triggerTelegramHaptic(style: 'light' | 'medium' | 'heavy' = 'light'): void {
  try {
    const tg = getTelegramWebApp();
    if (tg?.initData) {
      tg.HapticFeedback?.impactOccurred(style);
    }
  } catch {
    // Ignore outside Telegram client
  }
}

export function syncTelegramBackButton(visible: boolean, onBack: () => void): () => void {
  const tg = getTelegramWebApp();
  if (!tg?.initData || !tg.BackButton) {
    return () => undefined;
  }

  try {
    if (visible) {
      tg.BackButton.onClick(onBack);
      tg.BackButton.show();
    } else {
      tg.BackButton.hide();
    }
  } catch {
    // Ignore outside Telegram client
  }

  return () => {
    try {
      tg.BackButton?.offClick(onBack);
    } catch {
      // Ignore cleanup errors
    }
  };
}
