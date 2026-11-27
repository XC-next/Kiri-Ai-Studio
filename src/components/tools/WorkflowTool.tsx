import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Layers,
  Loader2,
  Megaphone,
  Play,
  Youtube,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

type KitId = 'tiktok' | 'youtube' | 'business';

interface KitOutput {
  scriptText?: string;
  secondaryText?: string;
  imageUrl?: string;
  audioUrl?: string;
  musicUrl?: string;
}

const KITS: Array<{
  id: KitId;
  title: string;
  titleKm: string;
  subtitle: string;
  cost: number;
  icon: React.ComponentType<{ className?: string }>;
  deliverables: string[];
}> = [
  {
    id: 'tiktok',
    title: 'TikTok Launch Pack',
    titleKm: 'ឈុតផលិត TikTok រហ័ស',
    subtitle: '30s Viral Hook & Script + 9:16 Cover Visual + Khmer/EN Voiceover',
    cost: 15,
    icon: Film,
    deliverables: ['30s Viral Script', '9:16 Cover Image', 'Studio Voiceover (WAV)'],
  },
  {
    id: 'youtube',
    title: 'YouTube Creator Kit',
    titleKm: 'ឈុតផលិត YouTube ពេញលេញ',
    subtitle: 'Full Video Script + 16:9 HD Thumbnail + Timed .SRT Subtitles',
    cost: 15,
    icon: Youtube,
    deliverables: ['Production Script', '16:9 Thumbnail', 'Timed .SRT Subtitles'],
  },
  {
    id: 'business',
    title: 'Business Ad Campaign Kit',
    titleKm: 'ឈុតផ្សព្វផ្សាយអាជីវកម្ម',
    subtitle: 'Khmer/English Ad Copy + Commercial Product Visual + Bilingual Translation',
    cost: 13,
    icon: Megaphone,
    deliverables: ['Ad Copy & Hook', '4:3 Commercial Visual', 'Khmer ↔ English Translation'],
  },
];

export function WorkflowTool() {
  const {
    currentUser,
    canCreate,
    availableCredits,
    projects,
    createProject,
    getAuthHeaders,
    recordGenerationAndLog,
    language,
    openAuthModal,
  } = useStudio();

  const [kitId, setKitId] = useState<KitId>('tiktok');
  const [topic, setTopic] = useState('');
  const [outputLang, setOutputLang] = useState('Khmer & English');
  const [projectId, setProjectId] = useState('');
  const [autoCreateProject, setAutoCreateProject] = useState(true);
  const [includeBeat, setIncludeBeat] = useState(false);

  const [running, setRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState<string>('');
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [result, setResult] = useState<KitOutput | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedKit = KITS.find((k) => k.id === kitId) || KITS[0];
  const totalCost = selectedKit.cost + (includeBeat ? 10 : 0);

  const runPipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || running) return;
    if (!canCreate) {
      openAuthModal('login');
      return;
    }

    if (availableCredits < totalCost) {
      setError(
        language === 'km'
          ? `ត្រូវការ ${totalCost} Credits សម្រាប់ឈុតនេះ។`
          : `Requires ${totalCost} AI Credits to run this campaign pipeline.`
      );
      return;
    }

    setRunning(true);
    setError(null);
    setResult({});
    setCompletedSteps([]);

    try {
      const headers = await getAuthHeaders();
      let targetProjectId = projectId;
      if (currentUser && !targetProjectId && autoCreateProject) {
        setCurrentStep('Creating campaign project...');
        targetProjectId = await createProject({
          title: `${selectedKit.title}: ${topic.trim().slice(0, 50)}`,
          description: `Generated via ${selectedKit.title} (${outputLang})`,
          category: kitId === 'business' ? 'business' : kitId,
        });
        setProjectId(targetProjectId);
      }

      const out: KitOutput = {};

      // Step 1: Script or Ad Copy
      setCurrentStep('Step 1/3: Writing campaign script & hooks...');
      const scriptRes = await fetch('/api/ai/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          action: 'script',
          platform: kitId === 'business' ? 'ads' : kitId,
          language: outputLang,
          prompt: topic.trim(),
        }),
      });
      const scriptData = (await scriptRes.json()) as {
        outputText?: string;
        model?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!scriptRes.ok || !scriptData.outputText) {
        throw new Error(scriptData.error || 'Step 1 script generation failed.');
      }
      out.scriptText = scriptData.outputText;
      setResult({ ...out });
      setCompletedSteps((prev) => [...prev, 'Script & Hooks']);
      await recordGenerationAndLog({
        category: 'video',
        toolType: `${kitId}-workflow-script`,
        model: scriptData.model || 'gemini-4-hydrogen',
        prompt: topic.trim(),
        outputText: scriptData.outputText,
        creditsUsed: 3,
        status: 'completed',
        endpoint: '/api/ai/video',
        statusCode: 200,
        latencyMs: scriptData.latencyMs || 600,
        projectId: targetProjectId || undefined,
      });

      // Step 2: Visual Cover / Thumbnail / Product Visual
      setCurrentStep('Step 2/3: Rendering visual asset...');
      const aspectRatio = kitId === 'tiktok' ? '9:16' : kitId === 'youtube' ? '16:9' : '4:3';
      const visualStyle =
        kitId === 'business'
          ? 'Commercial Product'
          : kitId === 'youtube'
          ? 'Cinematic Studio'
          : 'Minimalist Ad';
      const imgRes = await fetch('/api/ai/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          model: 'gemini-3.1-flash-lite-image',
          prompt: `${topic.trim()}. High-impact ${kitId} creator cover visual, clean composition, zero clutter`,
          style: visualStyle,
          aspectRatio,
        }),
      });
      const imgData = (await imgRes.json()) as {
        mediaUrl?: string;
        model?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!imgRes.ok || !imgData.mediaUrl) {
        throw new Error(imgData.error || 'Step 2 visual rendering failed.');
      }
      out.imageUrl = imgData.mediaUrl;
      setResult({ ...out });
      setCompletedSteps((prev) => [...prev, `${aspectRatio} Visual`]);
      await recordGenerationAndLog({
        category: 'image',
        toolType: `${kitId}-workflow-visual`,
        model: imgData.model || 'gemini-3.1-flash-lite-image',
        prompt: topic.trim(),
        mediaUrl: imgData.mediaUrl,
        aspectRatio,
        creditsUsed: 8,
        status: 'completed',
        endpoint: '/api/ai/image',
        statusCode: 200,
        latencyMs: imgData.latencyMs || 1400,
        projectId: targetProjectId || undefined,
      });

      // Step 3: Voiceover / Subtitles / Translation
      if (kitId === 'tiktok') {
        setCurrentStep('Step 3/3: Synthesizing TikTok studio voiceover...');
        const voicePrompt = out.scriptText.slice(0, 700);
        const voiceRes = await fetch('/api/ai/voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            mode: 'single',
            text: voicePrompt,
            voiceName: 'Kore',
            style: 'TikTok Energetic Creator',
            language: outputLang,
          }),
        });
        const voiceData = (await voiceRes.json()) as {
          mediaUrl?: string;
          model?: string;
          latencyMs?: number;
          error?: string;
        };
        if (!voiceRes.ok || !voiceData.mediaUrl) {
          throw new Error(voiceData.error || 'Step 3 voiceover synthesis failed.');
        }
        out.audioUrl = voiceData.mediaUrl;
        setResult({ ...out });
        setCompletedSteps((prev) => [...prev, 'Voiceover WAV']);
        await recordGenerationAndLog({
          category: 'voice',
          toolType: 'tiktok-workflow-voice',
          model: voiceData.model || 'gemini-3.8-flash-lite-tts',
          prompt: voicePrompt,
          mediaUrl: voiceData.mediaUrl,
          creditsUsed: 4,
          status: 'completed',
          endpoint: '/api/ai/voice',
          statusCode: 200,
          latencyMs: voiceData.latencyMs || 900,
          projectId: targetProjectId || undefined,
        });
      } else if (kitId === 'youtube') {
        setCurrentStep('Step 3/3: Formatting timed .SRT subtitles...');
        const srtRes = await fetch('/api/ai/video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            action: 'subtitles',
            language: outputLang,
            prompt: out.scriptText.slice(0, 3500),
          }),
        });
        const srtData = (await srtRes.json()) as {
          outputText?: string;
          model?: string;
          latencyMs?: number;
          error?: string;
        };
        if (!srtRes.ok || !srtData.outputText) {
          throw new Error(srtData.error || 'Step 3 subtitle formatting failed.');
        }
        out.secondaryText = srtData.outputText;
        setResult({ ...out });
        setCompletedSteps((prev) => [...prev, 'Timed .SRT Subtitles']);
        await recordGenerationAndLog({
          category: 'video',
          toolType: 'youtube-workflow-subtitles',
          model: srtData.model || 'gemini-4-hydrogen',
          prompt: topic.trim(),
          outputText: srtData.outputText,
          creditsUsed: 4,
          status: 'completed',
          endpoint: '/api/ai/video',
          statusCode: 200,
          latencyMs: srtData.latencyMs || 650,
          projectId: targetProjectId || undefined,
        });
      } else {
        setCurrentStep('Step 3/3: Creating Khmer ↔ English ad translation...');
        const trRes = await fetch('/api/ai/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            sourceLang: 'English',
            targetLang: 'Khmer',
            mode: 'document',
            content: out.scriptText.slice(0, 3500),
          }),
        });
        const trData = (await trRes.json()) as {
          translatedText?: string;
          model?: string;
          latencyMs?: number;
          error?: string;
        };
        if (!trRes.ok || !trData.translatedText) {
          throw new Error(trData.error || 'Step 3 translation failed.');
        }
        out.secondaryText = trData.translatedText;
        setResult({ ...out });
        setCompletedSteps((prev) => [...prev, 'Khmer Translation']);
        await recordGenerationAndLog({
          category: 'translation',
          toolType: 'business-workflow-translation',
          model: trData.model || 'gemini-4-hydrogen',
          prompt: topic.trim(),
          outputText: trData.translatedText,
          languagePair: 'English → Khmer',
          creditsUsed: 2,
          status: 'completed',
          endpoint: '/api/ai/translate',
          statusCode: 200,
          latencyMs: trData.latencyMs || 500,
          projectId: targetProjectId || undefined,
        });
      }

      // Optional Step 4: Lyria 30s Background Music
      if (includeBeat) {
        setCurrentStep('Bonus Step: Composing 30s Lyria soundtrack...');
        const musicRes = await fetch('/api/ai/music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            prompt: `Modern creator background music for: ${topic.trim()}`,
            mood: kitId === 'business' ? 'Cinematic Tech Corporate' : 'Upbeat TikTok Pop Beat',
          }),
        });
        const musicData = (await musicRes.json()) as {
          mediaUrl?: string;
          model?: string;
          latencyMs?: number;
          error?: string;
        };
        if (musicRes.ok && musicData.mediaUrl) {
          out.musicUrl = musicData.mediaUrl;
          setResult({ ...out });
          setCompletedSteps((prev) => [...prev, '30s Soundtrack']);
          await recordGenerationAndLog({
            category: 'voice',
            toolType: 'workflow-lyria-soundtrack',
            model: musicData.model || 'lyria-3-clip-preview',
            prompt: topic.trim(),
            mediaUrl: musicData.mediaUrl,
            creditsUsed: 10,
            status: 'completed',
            endpoint: '/api/ai/music',
            statusCode: 200,
            latencyMs: musicData.latencyMs || 1800,
            projectId: targetProjectId || undefined,
          });
        }
      }

      setCurrentStep('Campaign Kit completed and saved to your Project!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Campaign pipeline stopped with an error.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Kit Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {KITS.map((kit) => {
          const Icon = kit.icon;
          const active = kitId === kit.id;
          return (
            <button
              key={kit.id}
              type="button"
              onClick={() => setKitId(kit.id)}
              className={`text-left rounded-xl p-4 border transition-colors flex flex-col justify-between gap-3 ${
                active
                  ? 'bg-[#1C2232] border-indigo-500'
                  : 'bg-[#161A23] border-[#262C3D] hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-lg bg-[#0F1219] border border-[#262C3D] flex items-center justify-center text-indigo-400">
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-xs font-mono-tabular text-indigo-300">{kit.cost} cr</span>
              </div>
              <div>
                <div className="text-sm font-semibold text-white">
                  {language === 'km' ? kit.titleKm : kit.title}
                </div>
                <div className="text-xs text-slate-400 mt-1">{kit.subtitle}</div>
              </div>
              <div className="text-[11px] text-slate-500 pt-2 border-t border-[#262C3D]">
                {kit.deliverables.join(' · ')}
              </div>
            </button>
          );
        })}
      </div>

      {/* Pipeline Builder + Deliverables Board */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={runPipeline}
          className="lg:col-span-5 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              {language === 'km' ? 'បង្កើតឈុតមាតិកាស្វ័យប្រវត្តិ' : 'Multi-Asset Pipeline'}
            </h3>
            <span className="text-xs font-mono-tabular text-indigo-300">{totalCost} cr</span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              {language === 'km' ? 'ប្រធានបទ / ផលិតផល / គំនិត' : 'Campaign Topic or Product Brief'}
            </label>
            <textarea
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              rows={4}
              required
              placeholder={
                language === 'km'
                  ? 'ឧទាហរណ៍៖ ផ្សព្វផ្សាយហាងកាហ្វេពិសេសនៅភ្នំពេញ សម្រាប់យុវវ័យ...'
                  : 'e.g., Launch campaign for a Phnom Penh specialty matcha cafe targeting young creators...'
              }
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Output Language</label>
              <select
                value={outputLang}
                onChange={(e) => setOutputLang(e.target.value)}
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                <option value="Khmer & English">Khmer & English</option>
                <option value="Khmer">Khmer (ភាសាខ្មែរ)</option>
                <option value="English">English</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Save to Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                <option value="">
                  {autoCreateProject ? 'Auto-create new project' : 'No project'}
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {!projectId && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCreateProject}
                  onChange={(e) => setAutoCreateProject(e.target.checked)}
                  className="accent-indigo-500"
                />
                Automatically create & link a Campaign Project
              </label>
            )}
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeBeat}
                onChange={(e) => setIncludeBeat(e.target.checked)}
                className="accent-indigo-500"
              />
              Add 30s Lyria AI Soundtrack (+10 credits)
            </label>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={running || !topic.trim()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? currentStep || 'Running Pipeline...' : `Launch ${selectedKit.title}`}
          </button>
        </form>

        {/* Deliverables Preview Board */}
        <div className="lg:col-span-7 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-white">Campaign Deliverables</h4>
            {completedSteps.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>{completedSteps.join(' · ')}</span>
              </div>
            )}
          </div>

          {!result || (!result.scriptText && !result.imageUrl && !result.audioUrl) ? (
            <div className="min-h-[320px] rounded-xl bg-[#0B0D12] border border-[#262C3D] flex flex-col items-center justify-center text-center p-6 space-y-2 text-slate-500">
              <Layers className="w-8 h-8 text-slate-600" />
              <p className="text-xs max-w-sm">
                Run a creator workflow to generate your script, visual artwork, and voice/subtitles in one coordinated pipeline.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {result.imageUrl && (
                <div className="bg-[#0B0D12] border border-[#262C3D] rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <img
                    src={result.imageUrl}
                    alt="Campaign Cover"
                    referrerPolicy="no-referrer"
                    className="h-36 w-auto rounded-lg object-cover border border-[#262C3D]"
                  />
                  <a
                    href={`${result.imageUrl}?download=1`}
                    download="kiri-campaign-visual.png"
                    className="px-3.5 py-2 rounded-lg bg-[#161A23] border border-[#262C3D] hover:border-indigo-500 text-xs text-white inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Cover Image
                  </a>
                </div>
              )}

              {result.audioUrl && (
                <div className="bg-[#0B0D12] border border-[#262C3D] rounded-xl p-3 space-y-2">
                  <div className="text-xs font-medium text-slate-300">Voiceover (WAV)</div>
                  <audio controls src={result.audioUrl} className="w-full" />
                </div>
              )}

              {result.musicUrl && (
                <div className="bg-[#0B0D12] border border-[#262C3D] rounded-xl p-3 space-y-2">
                  <div className="text-xs font-medium text-slate-300">30s Lyria Soundtrack (MP3)</div>
                  <audio controls src={result.musicUrl} className="w-full" />
                </div>
              )}

              {result.scriptText && (
                <div className="bg-[#0B0D12] border border-[#262C3D] rounded-xl p-4 space-y-2">
                  <div className="text-xs font-medium text-indigo-300">Production Script / Copy</div>
                  <pre className="text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed max-h-56 overflow-y-auto">
                    {result.scriptText}
                  </pre>
                </div>
              )}

              {result.secondaryText && (
                <div className="bg-[#0B0D12] border border-[#262C3D] rounded-xl p-4 space-y-2">
                  <div className="text-xs font-medium text-indigo-300">
                    {kitId === 'youtube' ? 'Timed .SRT Subtitles' : 'Khmer Bilingual Translation'}
                  </div>
                  <pre className="text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto">
                    {result.secondaryText}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
