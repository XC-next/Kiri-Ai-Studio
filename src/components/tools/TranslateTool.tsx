import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Download, Languages, Mic, Upload, Volume2 } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

const LANGUAGE_PAIRS = [
  { id: 'km-en', source: 'Khmer', target: 'English', label: 'Khmer → English (ខ្មែរ → អង់គ្លេស)' },
  { id: 'en-km', source: 'English', target: 'Khmer', label: 'English → Khmer (អង់គ្លេស → ខ្មែរ)' },
  { id: 'zh-km', source: 'Chinese', target: 'Khmer', label: 'Chinese → Khmer (ចិន → ខ្មែរ)' },
  { id: 'km-zh', source: 'Khmer', target: 'Chinese', label: 'Khmer → Chinese (ខ្មែរ → ចិន)' },
  { id: 'ja-km', source: 'Japanese', target: 'Khmer', label: 'Japanese → Khmer (ជប៉ុន → ខ្មែរ)' },
  { id: 'km-ja', source: 'Khmer', target: 'Japanese', label: 'Khmer → Japanese (ខ្មែរ → ជប៉ុន)' },
  { id: 'ko-km', source: 'Korean', target: 'Khmer', label: 'Korean → Khmer (កូរ៉េ → ខ្មែរ)' },
  { id: 'km-ko', source: 'Khmer', target: 'Korean', label: 'Khmer → Korean (ខ្មែរ → កូរ៉េ)' },
];

export function TranslateTool() {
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

  const [pairId, setPairId] = useState('en-km');
  const [mode, setMode] = useState<'text' | 'document' | 'subtitle'>('text');
  const [projectId, setProjectId] = useState('');
  const [content, setContent] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (toolPrefill?.tool === 'translation' && toolPrefill.text) {
      setContent(toolPrefill.text.slice(0, 18000));
      clearToolPrefill();
    }
  }, [toolPrefill, clearToolPrefill]);

  const selectedPair = LANGUAGE_PAIRS.find((p) => p.id === pairId) || LANGUAGE_PAIRS[0];
  const creditCost = 2;

  const handleSwap = () => {
    const [src, tgt] = pairId.split('-');
    const swapped = `${tgt}-${src}`;
    if (LANGUAGE_PAIRS.some((p) => p.id === swapped)) {
      setPairId(swapped);
    }
    if (output) {
      setContent(output);
      setOutput('');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const txt = String(reader.result || '');
      setContent(txt.slice(0, 18000));
      if (file.name.endsWith('.srt') || file.name.endsWith('.vtt')) {
        setMode('subtitle');
      } else {
        setMode('document');
      }
    };
    reader.readAsText(file);
  };

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || loading) return;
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
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          sourceLang: selectedPair.source,
          targetLang: selectedPair.target,
          mode,
          content,
        }),
      });

      const data = (await res.json()) as {
        translatedText?: string;
        model?: string;
        latencyMs?: number;
        error?: string;
      };

      if (!res.ok || !data.translatedText) {
        await recordGenerationAndLog({
          category: 'translation',
          toolType: `${mode}-translation`,
          model: 'gemini-4-hydrogen',
          prompt: content,
          languagePair: `${selectedPair.source} → ${selectedPair.target}`,
          creditsUsed: 0,
          status: 'failed',
          endpoint: '/api/ai/translate',
          statusCode: res.status,
          latencyMs: data.latencyMs || 0,
          errorMessage: data.error || 'Translation failed',
          projectId: projectId || undefined,
        });
        throw new Error(data.error || 'Translation failed.');
      }

      setOutput(data.translatedText);
      await recordGenerationAndLog({
        category: 'translation',
        toolType: `${mode}-translation`,
        model: data.model || 'gemini-4-hydrogen',
        prompt: content,
        outputText: data.translatedText,
        languagePair: `${selectedPair.source} → ${selectedPair.target}`,
        creditsUsed: creditCost,
        status: 'completed',
        endpoint: '/api/ai/translate',
        statusCode: 200,
        latencyMs: data.latencyMs || 450,
        projectId: projectId || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!output) return;
    const ext = mode === 'subtitle' ? 'srt' : 'txt';
    const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kiri-translation-${pairId}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <form onSubmit={handleTranslate} className="space-y-4">
      <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pairId}
            onChange={(e) => setPairId(e.target.value)}
            className="bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
          >
            {LANGUAGE_PAIRS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap languages"
            className="p-2 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-slate-300"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0F1219] border border-[#262C3D]">
            {(['text', 'document', 'subtitle'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize ${
                  mode === m ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            aria-label="Project"
            className="bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-200"
          >
            <option value="">No Project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <label className="px-3 py-2 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Upload .srt / .txt
            <input
              type="file"
              accept=".txt,.md,.srt,.vtt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{selectedPair.source}</span>
            <span className="font-mono-tabular">{content.length} chars</span>
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={10}
            required
            placeholder={
              mode === 'subtitle'
                ? '1\n00:00:01,000 --> 00:00:04,000\nWelcome to Kiri AI Studio!'
                : language === 'km'
                ? 'បញ្ចូលអត្ថបទ ឯកសារ ឬ Subtitle ដើម្បីបកប្រែ...'
                : 'Enter text, document excerpt, or SRT subtitles to translate...'
            }
            className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4 space-y-2 flex flex-col">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{selectedPair.target}</span>
            <div className="flex flex-wrap items-center gap-2">
              {output && (
                <>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => sendToTool('voice', output)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    To Voice
                  </button>
                  <button
                    type="button"
                    onClick={() => sendToTool('tts', output)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    To TTS
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="flex-1 min-h-[238px] bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 text-sm text-slate-100 whitespace-pre-wrap overflow-y-auto">
            {output || (
              <span className="text-slate-500">
                {language === 'km'
                  ? 'លទ្ធផលបកប្រែនឹងបង្ហាញនៅទីនេះ...'
                  : 'Translated output will appear here...'}
              </span>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={loading || !content.trim()}
          className="min-h-[44px] px-6 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2"
        >
          <Languages className="w-4 h-4" />
          {loading ? 'Translating...' : `Translate (${creditCost} credits)`}
        </button>
      </div>
    </form>
  );
}
