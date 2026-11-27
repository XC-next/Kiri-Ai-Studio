import React, { useEffect, useState } from 'react';
import { Download, Mic, Music, Users, Volume2 } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

const VOICES = [
  { id: 'Kore', label: 'Kore · Female (Clear Studio)' },
  { id: 'Zephyr', label: 'Zephyr · Female (Warm Natural)' },
  { id: 'Puck', label: 'Puck · Male (Energetic Creator)' },
  { id: 'Charon', label: 'Charon · Male (Deep Documentary)' },
  { id: 'Fenrir', label: 'Fenrir · Male (Authoritative Ad)' },
];

const VOICE_STYLES = [
  'TikTok Energetic Creator',
  'Professional News Anchor',
  'Calm Documentary Storyteller',
  'Commercial Product Ad',
  'Warm Conversational Host',
];

const MUSIC_MOODS = [
  'Modern Lo-Fi Khmer Chill',
  'Upbeat TikTok Pop Beat',
  'Cinematic Tech Corporate',
  'Warm Acoustic Cafe',
  'Energetic Electronic Ad',
];

export function VoiceTool() {
  const {
    canCreate,
    availableCredits,
    projects,
    getAuthHeaders,
    recordGenerationAndLog,
    language,
    openAuthModal,
    toolPrefill,
    clearToolPrefill,
  } = useStudio();

  const [mode, setMode] = useState<'single' | 'dual' | 'music'>('single');
  const [text, setText] = useState('');
  const [secondaryText, setSecondaryText] = useState('');
  const [voiceName, setVoiceName] = useState('Kore');
  const [secondaryVoiceName, setSecondaryVoiceName] = useState('Puck');
  const [style, setStyle] = useState(VOICE_STYLES[0]);
  const [musicMood, setMusicMood] = useState(MUSIC_MOODS[0]);
  const [projectId, setProjectId] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [lyricsNote, setLyricsNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (toolPrefill?.tool === 'voice' && toolPrefill.text) {
      setMode('single');
      setText(toolPrefill.text.slice(0, 6000));
      clearToolPrefill();
    }
  }, [toolPrefill, clearToolPrefill]);

  const creditCost = mode === 'music' ? 10 : mode === 'dual' ? 6 : 4;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || loading) return;
    if (!canCreate) {
      openAuthModal('login');
      return;
    }

    if (availableCredits < creditCost) {
      setError('Insufficient AI Credits.');
      return;
    }

    setLoading(true);
    setError(null);
    setLyricsNote(null);

    try {
      const headers = await getAuthHeaders();

      if (mode === 'music') {
        const res = await fetch('/api/ai/music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            prompt: text,
            mood: musicMood,
          }),
        });

        const data = (await res.json()) as {
          mediaUrl?: string;
          lyrics?: string;
          model?: string;
          latencyMs?: number;
          error?: string;
        };

        if (!res.ok || !data.mediaUrl) {
          await recordGenerationAndLog({
            category: 'voice',
            toolType: 'ai-music-clip',
            model: 'lyria-3-clip-preview',
            prompt: text,
            creditsUsed: 0,
            status: 'failed',
            endpoint: '/api/ai/music',
            statusCode: res.status,
            latencyMs: data.latencyMs || 0,
            errorMessage: data.error || 'Music generation failed',
            projectId: projectId || undefined,
          });
          throw new Error(data.error || 'AI Music generation failed.');
        }

        setAudioUrl(data.mediaUrl);
        if (data.lyrics) setLyricsNote(data.lyrics);

        await recordGenerationAndLog({
          category: 'voice',
          toolType: 'ai-music-clip',
          model: data.model || 'lyria-3-clip-preview',
          prompt: text,
          outputText: data.lyrics || undefined,
          mediaUrl: data.mediaUrl,
          creditsUsed: creditCost,
          status: 'completed',
          endpoint: '/api/ai/music',
          statusCode: 200,
          latencyMs: data.latencyMs || 1800,
          projectId: projectId || undefined,
        });
        return;
      }

      const res = await fetch('/api/ai/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          mode,
          text,
          secondaryText,
          voiceName,
          secondaryVoiceName,
          style,
          language: language === 'km' ? 'Khmer or English' : 'English',
        }),
      });

      const data = (await res.json()) as {
        mediaUrl?: string;
        model?: string;
        latencyMs?: number;
        error?: string;
      };

      if (!res.ok || !data.mediaUrl) {
        await recordGenerationAndLog({
          category: 'voice',
          toolType: mode === 'dual' ? 'dual-speaker-voice' : 'text-to-voice',
          model: mode === 'dual' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts',
          prompt: text,
          creditsUsed: 0,
          status: 'failed',
          endpoint: '/api/ai/voice',
          statusCode: res.status,
          latencyMs: data.latencyMs || 0,
          errorMessage: data.error || 'Voice generation failed',
          projectId: projectId || undefined,
        });
        throw new Error(data.error || 'Voice generation failed.');
      }

      setAudioUrl(data.mediaUrl);
      await recordGenerationAndLog({
        category: 'voice',
        toolType: mode === 'dual' ? 'dual-speaker-voice' : 'text-to-voice',
        model: data.model || 'gemini-3.8-flash-lite-tts',
        prompt: text,
        mediaUrl: data.mediaUrl,
        creditsUsed: creditCost,
        status: 'completed',
        endpoint: '/api/ai/voice',
        statusCode: 200,
        latencyMs: data.latencyMs || 800,
        projectId: projectId || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate audio.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleGenerate}
        className="lg:col-span-7 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-white">
            {language === 'km' ? 'បង្កើតសំឡេង & ភ្លេង AI Studio' : 'AI Voice & Music Studio'}
          </h3>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0F1219] border border-[#262C3D]">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                mode === 'single' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              Single Voice (4 cr)
            </button>
            <button
              type="button"
              onClick={() => setMode('dual')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                mode === 'dual' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Dual Podcast (6 cr)
            </button>
            <button
              type="button"
              onClick={() => setMode('music')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                mode === 'music' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              AI Music 30s (10 cr)
            </button>
          </div>
        </div>

        {mode === 'music' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Musical Mood</label>
              <select
                value={musicMood}
                onChange={(e) => setMusicMood(e.target.value)}
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                {MUSIC_MOODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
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
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">
                {mode === 'dual' ? 'Host Voice' : 'Voice Persona'}
              </label>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Voice Style</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                {VOICE_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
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
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">
            {mode === 'music'
              ? 'Soundtrack / Beat Prompt'
              : mode === 'dual'
              ? 'Speaker 1 (Host) Script'
              : 'Voiceover Script'}
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            required
            placeholder={
              mode === 'music'
                ? 'Describe your 30-second creator soundtrack (instruments, tempo, vibe)...'
                : 'Enter the script to synthesize into expressive studio voice...'
            }
            className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        {mode === 'dual' && (
          <div className="space-y-3 pt-2 border-t border-[#262C3D]">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Speaker 2 (Guest) Voice</label>
              <select
                value={secondaryVoiceName}
                onChange={(e) => setSecondaryVoiceName(e.target.value)}
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Speaker 2 (Guest) Script</label>
              <textarea
                value={secondaryText}
                onChange={(e) => setSecondaryText(e.target.value)}
                rows={3}
                required
                placeholder="Enter the co-host reply line..."
                className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        )}

        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !text.trim()}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2"
        >
          {mode === 'music' ? <Music className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          {loading
            ? mode === 'music'
              ? 'Composing 30s Track...'
              : 'Synthesizing Voice...'
            : mode === 'music'
            ? 'Generate 30s AI Music (Lyria)'
            : 'Generate AI Voice'}
        </button>
      </form>

      <div className="lg:col-span-5 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-white">Audio Preview & Download</h4>
          <p className="text-xs text-slate-400">
            {mode === 'music'
              ? 'Lyria 30s studio MP3 background audio ready for TikTok, Reels, and YouTube.'
              : 'Studio 24kHz WAV voiceover output ready for TikTok, YouTube, and Podcasts.'}
          </p>
        </div>

        <div className="flex-1 min-h-[200px] rounded-xl bg-[#0B0D12] border border-[#262C3D] p-5 flex flex-col items-center justify-center gap-4">
          {audioUrl ? (
            <>
              <audio controls src={audioUrl} className="w-full" />
              {lyricsNote && (
                <div className="w-full max-h-28 overflow-y-auto bg-[#12151E] border border-[#262C3D] rounded-lg p-3 text-xs text-slate-300 whitespace-pre-wrap">
                  {lyricsNote}
                </div>
              )}
              <a
                href={`${audioUrl}?download=1`}
                download={mode === 'music' ? 'kiri-lyria-track.mp3' : 'kiri-ai-voice.wav'}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1C212E] border border-[#262C3D] hover:border-indigo-500 text-xs font-medium text-white inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                {mode === 'music' ? 'Download MP3 Audio' : 'Download WAV Audio'}
              </a>
            </>
          ) : (
            <div className="text-center space-y-2 text-slate-500">
              <Volume2 className="w-8 h-8 mx-auto text-slate-600" />
              <p className="text-xs">
                Generated voiceover or 30s soundtrack will appear here for instant playback.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
