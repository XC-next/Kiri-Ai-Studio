import {
  StudioModelConfig,
  StudioPlanConfig,
  StudioPlatformSettings,
  StudioProviderConfig,
} from '../types/studio';

export const DEFAULT_MODELS: StudioModelConfig[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    provider: 'Google Gemini',
    category: 'chat',
    creditCost: 2,
    enabled: true,
    badge: 'Fast · Khmer Native',
    description: 'High-speed multilingual assistant, translation, and script creation.',
  },
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    provider: 'Google Gemini',
    category: 'chat',
    creditCost: 5,
    enabled: true,
    badge: 'Pro Reasoning · Code',
    description: 'Deep reasoning for full-stack coding, document analysis, and complex workflows.',
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    name: 'Gemini Flash Image',
    provider: 'Google Gemini',
    category: 'image',
    creditCost: 8,
    enabled: true,
    badge: 'Fast Image · Edit',
    description: 'Text-to-Image and Image-to-Image editing for social thumbnails and ads.',
  },
  {
    id: 'gemini-nano-banana-2.1',
    name: 'Nano Banana 2.1',
    provider: 'Google Gemini',
    category: 'image',
    creditCost: 14,
    enabled: true,
    badge: '1K / 2K / 4K Studio',
    description: 'High-resolution commercial product photography and brand visuals.',
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    name: 'Gemini 3.8 Flash Lite TTS',
    provider: 'Google Gemini',
    category: 'tts',
    creditCost: 4,
    enabled: true,
    badge: 'Low-Latency Audio',
    description: 'Natural single-speaker voiceovers and multilingual Text-to-Speech.',
  },
  {
    id: 'gemini-3.8-flash-tts',
    name: 'Gemini 3.8 Flash TTS',
    provider: 'Google Gemini',
    category: 'voice',
    creditCost: 6,
    enabled: true,
    badge: 'Voice Design · Podcast',
    description: 'Custom voice personas and dual-speaker dialogue with natural pacing.',
  },
  {
    id: 'gemini-omni-1.2-flash',
    name: 'Gemini Omni 1.2 Flash',
    provider: 'Google Gemini',
    category: 'video',
    creditCost: 25,
    enabled: true,
    badge: '720p / 1080p Video',
    description: 'Text-to-Video and Image-to-Video motion synthesis via Interactions API.',
  },
  {
    id: 'lyria-3-clip-preview',
    name: 'Lyria 30s Clip',
    provider: 'Google Gemini',
    category: 'voice',
    creditCost: 10,
    enabled: true,
    badge: '30s Studio Soundtrack',
    description: 'Original 30-second MP3 background music & creator beats for TikTok and YouTube.',
  },
];

export const DEFAULT_PROVIDERS: StudioProviderConfig[] = [
  {
    id: 'google-gemini',
    name: 'Google Gemini Platform',
    endpoint: 'https://generativelanguage.googleapis.com',
    status: 'operational',
    capabilities: ['Chat', 'Code', 'Image', 'TTS', 'Transcription', 'Video'],
    latencyTargetMs: 650,
  },
  {
    id: 'telegram-bot-api',
    name: 'Telegram Mini Apps Bridge',
    endpoint: 'https://api.telegram.org',
    status: 'operational',
    capabilities: ['initData HMAC Auth', 'Mini App Viewport', 'Stars Billing'],
    latencyTargetMs: 180,
  },
  {
    id: 'custom-modular-api',
    name: 'Kiri Modular REST API',
    endpoint: '/api/v1',
    status: 'operational',
    capabilities: ['JWT Auth', 'User Profiles', 'Workspace Sync', 'Swagger OpenAPI'],
    latencyTargetMs: 45,
  },
];

export const DEFAULT_PLANS: StudioPlanConfig[] = [
  {
    id: 'free',
    name: 'Starter Free',
    audience: 'For general users & first-time creators',
    monthlyPriceUsd: 0,
    monthlyCredits: 250,
    features: [
      '250 starter AI Credits',
      'Khmer & English AI Chat',
      'Standard Translation & Scripts',
      'Project & History sync',
    ],
  },
  {
    id: 'pro',
    name: 'Creator Pro',
    audience: 'For TikTok Creators & YouTubers',
    monthlyPriceUsd: 12,
    monthlyCredits: 2500,
    features: [
      '2,500 AI Credits / month',
      'HD AI Images & 9:16 Thumbnails',
      'Dual-speaker Voiceovers & SRT Subtitles',
      'Priority inference queue',
    ],
  },
  {
    id: 'business',
    name: 'Business Studio',
    audience: 'For Small Businesses & Agencies',
    monthlyPriceUsd: 39,
    monthlyCredits: 10000,
    features: [
      '10,000 AI Credits / month',
      '4K Product Photography & Video Clips',
      'Multi-language Document & Ad Pipelines',
      'API Tools & Request Telemetry Logs',
    ],
  },
];

export const DEFAULT_PLATFORM_SETTINGS: StudioPlatformSettings = {
  starterCredits: 250,
  maintenanceMode: false,
  allowTelegramAuth: true,
  defaultLanguage: 'km',
  maxPromptLength: 8000,
};

export const SAMPLE_MEDIA_ASSETS = {
  hero: '/src/assets/images/kiri_studio_hero_1795782425762.jpg',
  tiktok: '/src/assets/images/kiri_sample_tiktok_1795782425081.jpg',
  product: '/src/assets/images/kiri_sample_product_1795782426593.jpg',
  avatar: '/src/assets/images/kiri_avatar_default_1795782426019.jpg',
};
