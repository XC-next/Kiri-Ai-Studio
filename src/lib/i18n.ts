import { Language, PersonaType, ToolCategoryId } from '../types/studio';

export const DICTIONARY = {
  km: {
    brand: 'Kiri AI Studio',
    nav: {
      home: 'ទំព័រដើម',
      tools: 'AI Tools',
      create: 'បង្កើតថ្មី',
      history: 'ប្រវត្តិ',
      profile: 'គណនី',
      admin: 'Admin',
    },
    cta: {
      newCreation: 'បង្កើតមាតិកា',
      signIn: 'ចូលប្រើប្រាស់',
      signOut: 'ចាកចេញ',
      upgrade: 'ដំឡើងគម្រោង',
      generate: 'បង្កើតឥឡូវនេះ',
      generating: 'កំពុងដំណើរការ...',
      download: 'ទាញយក',
      copy: 'ចម្លង',
      copied: 'បានចម្លង',
      delete: 'លុប',
      save: 'រក្សាទុក',
      cancel: 'បោះបង់',
    },
    home: {
      welcomeTitle: 'សួស្តីមកកាន់ Kiri AI Studio',
      welcomeSub: 'វេទិកាបង្កើតមាតិកា AI ពេញលេញសម្រាប់អ្នកបង្កើតមាតិកា អាជីវកម្ម និងអ្នកប្រើប្រាស់ទូទៅ',
      creditsBalance: 'សមតុល្យ AI Credits',
      totalCreations: 'មាតិកាបានបង្កើត',
      activeProjects: 'គម្រោងកំពុងដំណើរការ',
      quickTools: 'ឧបករណ៍ AI រហ័ស',
      recentProjects: 'គម្រោងថ្មីៗ',
      recentGenerations: 'លទ្ធផលថ្មីៗ',
      featuredModels: 'ម៉ូដែល AI លេចធ្លោ',
      upgradePlan: 'គម្រោងសមាជិក',
      newProject: 'គម្រោងថ្មី',
      noProjects: 'មិនទាន់មានគម្រោងនៅឡើយទេ។ បង្កើតគម្រោងដំបូងរបស់អ្នកដើម្បីរៀបចំមាតិកា។',
      noGenerations: 'មិនទាន់មានប្រវត្តិការបង្កើតនៅឡើយទេ។ ចាប់ផ្តើមប្រើប្រាស់ឧបករណ៍ AI ណាមួយខាងលើ។',
    },
    personas: {
      tiktok: {
        label: 'TikTok Creators',
        desc: 'បង្កើតរូបភាព សំឡេង វីដេអូ និង Script លឿនទាន់ចិត្ត',
      },
      youtube: {
        label: 'YouTubers',
        desc: 'បង្កើត Voice-over, Thumbnail និង Subtitles កម្រិតវិជ្ជាជីវៈ',
      },
      business: {
        label: 'Small Businesses',
        desc: 'បង្កើត Ads, រូបភាពផលិតផល និងមាតិកាទីផ្សារ',
      },
      general: {
        label: 'General Users',
        desc: 'Chat AI, បកប្រែភាសា និងបង្កើតរូបភាពប្រចាំថ្ងៃ',
      },
    } as Record<PersonaType, { label: string; desc: string }>,
    tools: {
      chat: {
        title: 'AI Chat',
        subtitle: 'ជំនួយការ AI ភាសាខ្មែរ កូដ និងឯកសារ',
      },
      image: {
        title: 'AI Image',
        subtitle: 'បង្កើត និងកែសម្រួលរូបភាពកម្រិតខ្ពស់',
      },
      voice: {
        title: 'AI Voice',
        subtitle: 'សំឡេងនិយាយប្រុស/ស្រី និង Podcast',
      },
      tts: {
        title: 'Text-to-Speech',
        subtitle: 'បំប្លែងអត្ថបទខ្មែរ និងអន្តរជាតិទៅជាសំឡេង',
      },
      translation: {
        title: 'AI Translation',
        subtitle: 'បកប្រែខ្មែរ ↔ អង់គ្លេស ចិន ជប៉ុន កូរ៉េ និង Subtitles',
      },
      video: {
        title: 'AI Video',
        subtitle: 'វីដេអូ AI, Script, Subtitle និងសង្ខេបវីដេអូ',
      },
      api: {
        title: 'API Tools',
        subtitle: 'គ្រប់គ្រង Providers, Models និង Logs',
      },
    } as Record<ToolCategoryId, { title: string; subtitle: string }>,
  },
  en: {
    brand: 'Kiri AI Studio',
    nav: {
      home: 'Home',
      tools: 'AI Tools',
      create: 'Create',
      history: 'History',
      profile: 'Profile',
      admin: 'Admin',
    },
    cta: {
      newCreation: 'New Creation',
      signIn: 'Sign In',
      signOut: 'Sign Out',
      upgrade: 'Upgrade Plan',
      generate: 'Generate Now',
      generating: 'Processing...',
      download: 'Download',
      copy: 'Copy',
      copied: 'Copied',
      delete: 'Delete',
      save: 'Save',
      cancel: 'Cancel',
    },
    home: {
      welcomeTitle: 'Welcome to Kiri AI Studio',
      welcomeSub: 'Full AI creation workspace for creators, small businesses, and everyday productivity.',
      creditsBalance: 'AI Credits Balance',
      totalCreations: 'Total Creations',
      activeProjects: 'Active Projects',
      quickTools: 'Quick AI Tools',
      recentProjects: 'Recent Projects',
      recentGenerations: 'Recent Generations',
      featuredModels: 'Featured AI Models',
      upgradePlan: 'Membership Plans',
      newProject: 'New Project',
      noProjects: 'No projects yet. Create your first project to organize assets.',
      noGenerations: 'No generations yet. Pick any AI tool to create your first asset.',
    },
    personas: {
      tiktok: {
        label: 'TikTok Creators',
        desc: 'Generate vertical visuals, voiceovers, short videos, and scripts',
      },
      youtube: {
        label: 'YouTubers',
        desc: 'Create long-form voiceovers, 16:9 thumbnails, and SRT subtitles',
      },
      business: {
        label: 'Small Businesses',
        desc: 'Produce product visuals, ad copy, and marketing assets',
      },
      general: {
        label: 'General Users',
        desc: 'AI chat assistant, translations, and everyday visual generation',
      },
    } as Record<PersonaType, { label: string; desc: string }>,
    tools: {
      chat: {
        title: 'AI Chat',
        subtitle: 'Khmer & multilingual assistant, code & document understanding',
      },
      image: {
        title: 'AI Image',
        subtitle: 'Text-to-Image, Image-to-Image, styles & aspect ratios',
      },
      voice: {
        title: 'AI Voice',
        subtitle: 'Expressive male/female voices & dual-speaker dialogue',
      },
      tts: {
        title: 'Text-to-Speech',
        subtitle: 'Convert Khmer, English & Asian languages to WAV/MP3 audio',
      },
      translation: {
        title: 'AI Translation',
        subtitle: 'Khmer ↔ English, Chinese, Japanese, Korean & Subtitles',
      },
      video: {
        title: 'AI Video',
        subtitle: 'Text/Image-to-Video, scripts, subtitles & video summary',
      },
      api: {
        title: 'API Tools',
        subtitle: 'Providers, model settings, request logs & error monitoring',
      },
    } as Record<ToolCategoryId, { title: string; subtitle: string }>,
  },
};

export function t(lang: Language) {
  return DICTIONARY[lang] ?? DICTIONARY.km;
}
