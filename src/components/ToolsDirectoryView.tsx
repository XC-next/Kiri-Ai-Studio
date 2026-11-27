import React from 'react';
import {
  ArrowRight,
  Cpu,
  Film,
  Image as ImageIcon,
  Languages,
  Layers,
  MessageSquare,
  Mic,
  Volume2,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { t } from '../lib/i18n';
import { CreateToolTab, ToolCategoryId } from '../types/studio';

const TOOL_CARDS: Array<{
  id: CreateToolTab;
  icon: React.ComponentType<{ className?: string }>;
  featuresEn: string[];
  featuresKm: string[];
}> = [
  {
    id: 'chat',
    icon: MessageSquare,
    featuresEn: [
      'AI Assistant Chat & Khmer Support',
      'Multiple AI Models (Hydrogen / Neon)',
      'Code Assistant & Document Understanding',
      'Real-Time Streaming & Chat History',
    ],
    featuresKm: [
      'ជំនួយការ AI Chat និងគាំទ្រភាសាខ្មែរពេញលេញ',
      'ម៉ូដែល AI ច្រើនជម្រើស (Hydrogen / Neon)',
      'ជំនួយការកូដ និងការវិភាគឯកសារ',
      'ឆ្លើយតបផ្ទាល់ (Streaming) និងរក្សាប្រវត្តិ',
    ],
  },
  {
    id: 'image',
    icon: ImageIcon,
    featuresEn: [
      'Text-to-Image & Image-to-Image',
      'Image Editing & Multiple Styles',
      'Aspect Ratios (1:1, 9:16, 16:9, 4:3)',
      'Saved Gallery, Download & Share',
    ],
    featuresKm: [
      'បង្កើតរូបភាពពីអត្ថបទ និងរូបភាពយោង',
      'កែសម្រួលរូបភាព និងរចនាប័ទ្មច្រើនប្រភេទ',
      'ជម្រើសខ្នាត 1:1, 9:16, 16:9, 4:3',
      'វិចិត្រសាលរូបភាព ទាញយក និងចែករំលែក',
    ],
  },
  {
    id: 'voice',
    icon: Mic,
    featuresEn: [
      'Text-to-Voice & AI Music 30s (Lyria)',
      'Male / Female Voice Personas',
      'Dual-Speaker Podcast Mode',
      'Instant Audio Preview & Download',
    ],
    featuresKm: [
      'បង្កើតសំឡេងនិយាយ និងភ្លេង AI 30វិនាទី',
      'សំឡេងប្រុស / ស្រី កម្រិតស្ទូឌីយោ',
      'មុខងារសន្ទនា Podcast ២នាក់',
      'ស្តាប់ផ្ទាល់ និងទាញយកជា WAV / MP3',
    ],
  },
  {
    id: 'tts',
    icon: Volume2,
    featuresEn: [
      'Convert Long Text to Audio',
      'Khmer TTS & Multilingual Voices',
      'Live Speed & Pitch Tone Control',
      'Tuned Studio WAV Export',
    ],
    featuresKm: [
      'បំប្លែងអត្ថបទវែងៗទៅជាសំឡេង',
      'គាំទ្រ Khmer TTS និងភាសាអន្តរជាតិ',
      'កំណត់ល្បឿន និងសំនៀង (Speed & Pitch)',
      'នាំចេញជាឯកសារ WAV កម្រិតខ្ពស់',
    ],
  },
  {
    id: 'translation',
    icon: Languages,
    featuresEn: [
      'Khmer ↔ English / Chinese / Japanese / Korean',
      'Document Translation (.txt / .md)',
      'SRT / VTT Subtitle Translation',
      'One-Click Send to Voice / TTS',
    ],
    featuresKm: [
      'បកប្រែ ខ្មែរ ↔ អង់គ្លេស ចិន ជប៉ុន កូរ៉េ',
      'បកប្រែឯកសារ (.txt / .md)',
      'បកប្រែអក្សររត់វីដេអូ (.SRT / .VTT)',
      'បញ្ជូនបន្តទៅ Voiceover / TTS ភ្លាមៗ',
    ],
  },
  {
    id: 'video',
    icon: Film,
    featuresEn: [
      'Text-to-Video & Image-to-Video',
      'AI Video Script (TikTok / YouTube)',
      'AI Subtitle Generator (.SRT)',
      'Video Translation & AI Summary',
    ],
    featuresKm: [
      'បង្កើតវីដេអូពីអត្ថបទ និងរូបភាព',
      'សរសេរ Script TikTok / YouTube / Ads',
      'បង្កើតអក្សររត់វីដេអូ (.SRT)',
      'បកប្រែវីដេអូ និងសង្ខេបខ្លឹមសារវីដេអូ',
    ],
  },
  {
    id: 'workflows',
    icon: Layers,
    featuresEn: [
      'TikTok Launch Pack (Script + 9:16 + Voice)',
      'YouTube Creator Kit (Script + 16:9 + .SRT)',
      'Business Ad Kit (Copy + Visual + Khmer)',
      'Optional 30s Lyria AI Soundtrack',
    ],
    featuresKm: [
      'ឈុត TikTok (Script + រូបភាព 9:16 + សំឡេង)',
      'ឈុត YouTube (Script + Thumbnail + .SRT)',
      'ឈុតអាជីវកម្ម (ខ្លឹមសារ + រូបភាព + បកប្រែ)',
      'អាចបន្ថែមភ្លេង AI 30វិនាទី ដោយស្វ័យប្រវត្តិ',
    ],
  },
  {
    id: 'api',
    icon: Cpu,
    featuresEn: [
      'Multi-Provider Status Registry',
      'Active Model & Credit Configuration',
      'Visual Usage & Latency Telemetry',
      'Live Endpoint Tester & CSV Export',
    ],
    featuresKm: [
      'បញ្ជី Providers និងស្ថានភាពសេវា',
      'ការកំណត់ AI Models និង Credits',
      'ក្រាហ្វតាមដានការប្រើប្រាស់ និងល្បឿន',
      'សាកល្បង API ផ្ទាល់ និងនាំចេញ CSV',
    ],
  },
];

export function ToolsDirectoryView() {
  const { language, openTool } = useStudio();
  const dict = t(language);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-white tracking-tight">
          {language === 'km' ? 'ឧបករណ៍ AI ទាំង ៧ ផ្នែក និងឈុតយុទ្ធនាការ' : 'All AI Studio Suites & Campaign Kits'}
        </h2>
        <p className="text-sm text-slate-400">
          {language === 'km'
            ? 'ជ្រើសរើសឧបករណ៍ AI ដែលអ្នកត្រូវការសម្រាប់បង្កើតមាតិកា អាជីវកម្ម ឬការងារប្រចាំថ្ងៃ។'
            : 'Choose a studio suite to start generating text, visuals, voiceovers, translations, videos, or full campaign kits.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {TOOL_CARDS.map((card) => {
          const Icon = card.icon;
          const title =
            card.id === 'workflows'
              ? language === 'km'
                ? 'ឈុតយុទ្ធនាការ AI'
                : 'Campaign Kits'
              : dict.tools[card.id as ToolCategoryId].title;
          const subtitle =
            card.id === 'workflows'
              ? language === 'km'
                ? 'បង្កើត Script រូបភាព និងសំឡេងក្នុងពេលតែមួយ'
                : 'Coordinated multi-asset creator & business pipelines'
              : dict.tools[card.id as ToolCategoryId].subtitle;
          const features = language === 'km' ? card.featuresKm : card.featuresEn;

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => openTool(card.id)}
              className="text-left bg-[#161A23] border border-[#262C3D] hover:border-indigo-500/60 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-lg bg-[#1F2536] border border-[#2D354C] flex items-center justify-center text-indigo-400">
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 transition-colors" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">{title}</h3>
                  <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
                </div>
                <ul className="space-y-1.5 pt-2 border-t border-[#262C3D]">
                  {features.map((feat) => (
                    <li key={feat} className="text-xs text-slate-300">
                      · {feat}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="text-xs font-medium text-indigo-400 group-hover:text-indigo-300">
                {language === 'km' ? 'បើកប្រើឧបករណ៍ →' : 'Open Workspace →'}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
