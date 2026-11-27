import React, { useEffect, useRef, useState } from 'react';
import { Download, Play, Volume2 } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

const TTS_LANGUAGES = [
  { id: 'Khmer', label: 'ភាសាខ្មែរ (Khmer)' },
  { id: 'English', label: 'English' },
  { id: 'Chinese (Mandarin)', label: '中文 (Chinese)' },
  { id: 'Japanese', label: '日本語 (Japanese)' },
  { id: 'Korean', label: '한국어 (Korean)' },
];

const TTS_VOICES = ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'];

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, length, true);

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export function TtsTool() {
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

  const [text, setText] = useState('');
  const [ttsLang, setTtsLang] = useState('Khmer');
  const [voiceName, setVoiceName] = useState('Kore');
  const [projectId, setProjectId] = useState('');
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const creditCost = 4;

  useEffect(() => {
    if (toolPrefill?.tool === 'tts' && toolPrefill.text) {
      setText(toolPrefill.text.slice(0, 6000));
      clearToolPrefill();
    }
  }, [toolPrefill, clearToolPrefill]);

  useEffect(() => {
    return () => {
      if (processedUrl && processedUrl.startsWith('blob:')) {
        URL.revokeObjectURL(processedUrl);
      }
    };
  }, [processedUrl]);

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

    try {
      const pitchInstruction =
        pitch > 2 ? 'slightly higher, brighter pitch' : pitch < -2 ? 'deeper, lower pitch' : 'balanced natural pitch';
      const speedInstruction =
        speed > 1.15 ? 'brisk reading pace' : speed < 0.85 ? 'slow, deliberate reading pace' : 'steady clear pace';

      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          mode: 'single',
          text,
          voiceName,
          language: ttsLang,
          style: `Clear Text-to-Speech narrator in ${ttsLang}, ${speedInstruction}, ${pitchInstruction}`,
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
          category: 'tts',
          toolType: 'text-to-speech',
          model: 'gemini-3.8-flash-lite-tts',
          prompt: text,
          languagePair: ttsLang,
          creditsUsed: 0,
          status: 'failed',
          endpoint: '/api/ai/voice',
          statusCode: res.status,
          latencyMs: data.latencyMs || 0,
          errorMessage: data.error || 'TTS failed',
          projectId: projectId || undefined,
        });
        throw new Error(data.error || 'Text-to-Speech conversion failed.');
      }

      setAudioUrl(data.mediaUrl);
      setProcessedUrl(null);
      await recordGenerationAndLog({
        category: 'tts',
        toolType: 'text-to-speech',
        model: data.model || 'gemini-3.8-flash-lite-tts',
        prompt: text,
        mediaUrl: data.mediaUrl,
        languagePair: ttsLang,
        creditsUsed: creditCost,
        status: 'completed',
        endpoint: '/api/ai/voice',
        statusCode: 200,
        latencyMs: data.latencyMs || 700,
        projectId: projectId || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to convert text to speech.');
    } finally {
      setLoading(false);
    }
  };

  const applyPlaybackSpeed = (rate: number) => {
    setSpeed(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const handleExportTunedWav = async () => {
    if (!audioUrl) return;
    if (speed === 1.0 && pitch === 0) {
      const a = document.createElement('a');
      a.href = `${audioUrl}?download=1`;
      a.download = 'kiri-tts-output.wav';
      a.click();
      return;
    }

    setExporting(true);
    try {
      const res = await fetch(audioUrl);
      const rawBuf = await res.arrayBuffer();
      const tempCtx = new AudioContext();
      const decoded = await tempCtx.decodeAudioData(rawBuf);
      await tempCtx.close();

      const rateFactor = speed * Math.pow(2, pitch / 12);
      const targetLength = Math.max(1, Math.ceil(decoded.length / rateFactor));
      const offline = new OfflineAudioContext(
        decoded.numberOfChannels,
        targetLength,
        decoded.sampleRate
      );
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.playbackRate.value = speed;
      source.detune.value = pitch * 100;
      source.connect(offline.destination);
      source.start(0);

      const rendered = await offline.startRendering();
      const wavBlob = encodeAudioBufferToWav(rendered);
      const blobUrl = URL.createObjectURL(wavBlob);
      setProcessedUrl(blobUrl);

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `kiri-tts-${speed.toFixed(2)}x-${pitch >= 0 ? `+${pitch}` : pitch}st.wav`;
      a.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to render tuned WAV export.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleGenerate}
        className="lg:col-span-7 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">
            {language === 'km' ? 'បំប្លែងអត្ថបទទៅជាសំឡេង (TTS)' : 'Text-to-Speech Studio'}
          </h3>
          <span className="text-xs font-mono-tabular text-indigo-300">4 credits</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Language</label>
            <select
              value={ttsLang}
              onChange={(e) => setTtsLang(e.target.value)}
              className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
            >
              {TTS_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Voice</label>
            <select
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
            >
              {TTS_VOICES.map((v) => (
                <option key={v} value={v}>
                  {v}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#0F1219] border border-[#262C3D] rounded-lg p-3">
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Speed Control</span>
              <span className="font-mono-tabular text-indigo-300">{speed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={speed}
              onChange={(e) => applyPlaybackSpeed(parseFloat(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Pitch Tone</span>
              <span className="font-mono-tabular text-indigo-300">
                {pitch > 0 ? `+${pitch}` : pitch} st
              </span>
            </div>
            <input
              type="range"
              min="-6"
              max="6"
              step="1"
              value={pitch}
              onChange={(e) => setPitch(parseInt(e.target.value, 10))}
              className="w-full accent-indigo-500"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">
            {language === 'km' ? 'អត្ថបទត្រូវបំប្លែង' : 'Text Content'}
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            required
            placeholder={
              language === 'km'
                ? 'សរសេរ ឬបិទភ្ជាប់អត្ថបទភាសាខ្មែរ ឬភាសាផ្សេងៗនៅទីនេះ...'
                : 'Paste article, narration, or Khmer text to convert into speech...'
            }
            className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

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
          <Play className="w-4 h-4" />
          {loading ? 'Converting to Audio...' : 'Convert Text to Speech'}
        </button>
      </form>

      <div className="lg:col-span-5 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-white">Export Studio Audio (WAV)</h4>
          <p className="text-xs text-slate-400">
            Supports Khmer TTS, English, Chinese, Japanese, and Korean with live speed & pitch WAV rendering.
          </p>
        </div>
        <div className="flex-1 min-h-[220px] rounded-xl bg-[#0B0D12] border border-[#262C3D] p-5 flex flex-col items-center justify-center gap-4">
          {audioUrl ? (
            <>
              <audio
                ref={audioRef}
                controls
                src={audioUrl}
                onLoadedMetadata={() => {
                  if (audioRef.current) audioRef.current.playbackRate = speed;
                }}
                className="w-full"
              />
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportTunedWav}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1C212E] border border-[#262C3D] hover:border-indigo-500 text-xs font-medium text-white inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                {exporting ? 'Rendering Tuned WAV...' : 'Export WAV'}
              </button>
            </>
          ) : (
            <div className="text-center space-y-2 text-slate-500">
              <Volume2 className="w-8 h-8 mx-auto text-slate-600" />
              <p className="text-xs">Converted speech audio will be ready to play and export here.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
