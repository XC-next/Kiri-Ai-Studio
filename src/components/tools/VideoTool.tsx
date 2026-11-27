import React, { useEffect, useState } from 'react';
import {
  Clapperboard,
  Download,
  FileText,
  Film,
  Languages,
  Mic,
  Subtitles,
  Upload,
  Volume2,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

type VideoAction =
  | 'script'
  | 'subtitles'
  | 'translate_video'
  | 'summary'
  | 'text_to_video'
  | 'image_to_video';

const VIDEO_ACTIONS: Array<{
  id: VideoAction;
  label: string;
  cost: number;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'script', label: 'AI Video Script', cost: 3, icon: FileText },
  { id: 'subtitles', label: 'AI Subtitles (.SRT)', cost: 4, icon: Subtitles },
  { id: 'translate_video', label: 'Video Translation', cost: 4, icon: Languages },
  { id: 'summary', label: 'Video Summary', cost: 3, icon: Clapperboard },
  { id: 'text_to_video', label: 'Text-to-Video', cost: 25, icon: Film },
  { id: 'image_to_video', label: 'Image-to-Video', cost: 25, icon: Film },
];

export function VideoTool() {
  const {
    canCreate,
    availableCredits,
    projects,
    getAuthHeaders,
    recordGenerationAndLog,
    language,
    openAuthModal,
    sendToTool,
    toolPrefill,
    clearToolPrefill,
  } = useStudio();

  const [action, setAction] = useState<VideoAction>('script');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('9:16');
  const [duration, setDuration] = useState('6s');
  const [platform, setPlatform] = useState<'tiktok' | 'youtube' | 'ads'>('tiktok');
  const [outputLang, setOutputLang] = useState('Khmer & English');
  const [projectId, setProjectId] = useState('');
  const [mediaUpload, setMediaUpload] = useState<{
    name: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [outputText, setOutputText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (toolPrefill?.tool === 'video' && toolPrefill.text) {
      setPrompt(toolPrefill.text);
      clearToolPrefill();
    }
  }, [toolPrefill, clearToolPrefill]);

  const activeMeta = VIDEO_ACTIONS.find((a) => a.id === action) || VIDEO_ACTIONS[0];

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setMediaUpload({
        name: file.name,
        base64,
        mimeType: file.type || 'image/png',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadText = () => {
    if (!outputText) return;
    const ext = action === 'subtitles' || action === 'translate_video' ? 'srt' : 'txt';
    const blob = new Blob([outputText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kiri-video-${action}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!prompt.trim() && !mediaUpload) || loading) return;
    if (!canCreate) {
      openAuthModal('login');
      return;
    }

    if (availableCredits < activeMeta.cost) {
      setError('Insufficient AI Credits.');
      return;
    }

    setLoading(true);
    setError(null);
    setVideoUrl(null);
    setOutputText(null);

    const includesAudio =
      (action === 'subtitles' || action === 'translate_video') &&
      mediaUpload?.mimeType.startsWith('audio/');

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          action,
          prompt,
          aspectRatio,
          duration,
          resolution: '720p',
          platform,
          language: outputLang,
          imageBase64: action === 'image_to_video' ? mediaUpload?.base64 : undefined,
          imageMimeType: action === 'image_to_video' ? mediaUpload?.mimeType : undefined,
          audioBase64: includesAudio ? mediaUpload?.base64 : undefined,
          audioMimeType: includesAudio ? mediaUpload?.mimeType : undefined,
        }),
      });

      const data = (await res.json()) as {
        mediaUrl?: string;
        outputText?: string;
        model?: string;
        latencyMs?: number;
        error?: string;
      };

      if (!res.ok) {
        await recordGenerationAndLog({
          category: 'video',
          toolType: action,
          model:
            action === 'text_to_video' || action === 'image_to_video'
              ? 'gemini-omni-1.2-flash'
              : 'gemini-4-hydrogen',
          prompt: prompt || mediaUpload?.name || action,
          creditsUsed: 0,
          status: 'failed',
          endpoint: '/api/ai/video',
          statusCode: res.status,
          latencyMs: data.latencyMs || 0,
          errorMessage: data.error || 'Video request failed',
          projectId: projectId || undefined,
        });
        throw new Error(data.error || 'Video workflow failed.');
      }

      if (data.mediaUrl) setVideoUrl(data.mediaUrl);
      if (data.outputText) setOutputText(data.outputText);

      await recordGenerationAndLog({
        category: 'video',
        toolType: action,
        model: data.model || 'gemini-4-hydrogen',
        prompt: prompt || mediaUpload?.name || action,
        outputText: data.outputText,
        mediaUrl: data.mediaUrl,
        aspectRatio,
        languagePair: action === 'translate_video' ? outputLang : undefined,
        creditsUsed: activeMeta.cost,
        status: 'completed',
        endpoint: '/api/ai/video',
        statusCode: 200,
        latencyMs: data.latencyMs || 1200,
        projectId: projectId || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video generation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 bg-[#161A23] border border-[#262C3D] rounded-xl p-2">
        {VIDEO_ACTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setAction(item.id);
                setError(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                action === item.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-[#1E2433]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label} ({item.cost} cr)
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleRun}
          className="lg:col-span-5 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">{activeMeta.label}</h3>
            <span className="text-xs font-mono-tabular text-indigo-300">
              {activeMeta.cost} credits
            </span>
          </div>

          {(action === 'text_to_video' || action === 'image_to_video') && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Aspect Ratio</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
                  className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
                >
                  <option value="9:16">9:16 (TikTok / Reels)</option>
                  <option value="16:9">16:9 (YouTube / Ads)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Duration</label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
                >
                  <option value="4s">4 seconds</option>
                  <option value="6s">6 seconds</option>
                  <option value="10s">10 seconds</option>
                </select>
              </div>
            </div>
          )}

          {(action === 'script' || action === 'translate_video' || action === 'subtitles' || action === 'summary') && (
            <div className={`grid ${action === 'script' ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
              {action === 'script' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Platform</label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as 'tiktok' | 'youtube' | 'ads')}
                    className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
                  >
                    <option value="tiktok">TikTok Short</option>
                    <option value="youtube">YouTube Video</option>
                    <option value="ads">Business Ad</option>
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  {action === 'translate_video' ? 'Target Language' : 'Language'}
                </label>
                <select
                  value={outputLang}
                  onChange={(e) => setOutputLang(e.target.value)}
                  className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
                >
                  <option value="Khmer & English">Khmer & English</option>
                  <option value="Khmer">Khmer (ភាសាខ្មែរ)</option>
                  <option value="English">English</option>
                  <option value="Chinese">Chinese (中文)</option>
                  <option value="Japanese">Japanese (日本語)</option>
                  <option value="Korean">Korean (한국어)</option>
                </select>
              </div>
            </div>
          )}

          {(action === 'image_to_video' || action === 'subtitles' || action === 'translate_video') && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">
                {action === 'image_to_video'
                  ? 'Starting Frame Image'
                  : 'Upload Video Audio Track (optional) or paste transcript below'}
              </label>
              <label className="min-h-[44px] px-3 py-2 rounded-lg bg-[#0F1219] border border-dashed border-[#333B52] hover:border-indigo-500 text-xs text-slate-300 flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-indigo-400" />
                <span className="truncate">
                  {mediaUpload ? mediaUpload.name : 'Choose file'}
                </span>
                <input
                  type="file"
                  accept={action === 'image_to_video' ? 'image/*' : 'audio/*'}
                  onChange={handleUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              {action === 'summary'
                ? 'Video Transcript or Script to Summarize'
                : action === 'subtitles'
                ? 'Dialogue / Script for SRT Generation'
                : action === 'translate_video'
                ? 'Source Video Transcript / SRT / Dialogue'
                : 'Scene Prompt / Topic'}
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={5}
              required={!(action === 'subtitles' || action === 'translate_video') || !mediaUpload}
              placeholder={
                action === 'translate_video'
                  ? 'Paste video dialogue or SRT timestamps to localize into voiceover + subtitles...'
                  : language === 'km'
                  ? 'សរសេរប្រធានបទវីដេអូ ឈុតឆាក ឬអត្ថបទ...'
                  : 'Describe the video scene, topic, or paste transcript...'
              }
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Project (Optional)</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
            >
              <option value="">No Project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2"
          >
            <Film className="w-4 h-4" />
            {loading ? 'Processing Video Task...' : `Run ${activeMeta.label}`}
          </button>
        </form>

        <div className="lg:col-span-7 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-white">Studio Output</h4>
            <div className="flex flex-wrap items-center gap-2">
              {videoUrl && (
                <a
                  href={`${videoUrl}?download=1`}
                  download="kiri-ai-video.mp4"
                  className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] text-xs text-indigo-300 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download MP4
                </a>
              )}
              {outputText && (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadText}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .{action === 'subtitles' || action === 'translate_video' ? 'SRT' : 'TXT'}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendToTool('voice', outputText)}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs text-indigo-300 inline-flex items-center gap-1.5"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Send to Voice
                  </button>
                  <button
                    type="button"
                    onClick={() => sendToTool('tts', outputText)}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs text-indigo-300 inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Send to TTS
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-[340px] rounded-xl bg-[#0B0D12] border border-[#262C3D] p-4 overflow-y-auto">
            {videoUrl ? (
              <video controls src={videoUrl} className="w-full max-h-[380px] rounded-lg" />
            ) : outputText ? (
              <pre className="text-sm text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                {outputText}
              </pre>
            ) : (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center text-slate-500 space-y-2">
                <Clapperboard className="w-8 h-8 text-slate-600" />
                <p className="text-xs max-w-sm">
                  Generate TikTok/YouTube production scripts, timed SRT subtitles, video translations, summaries, or Omni 1.2 Flash video clips.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
