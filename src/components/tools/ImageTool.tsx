import React, { useState } from 'react';
import { Download, Image as ImageIcon, Share2, Upload, Wand2 } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { SAMPLE_MEDIA_ASSETS } from '../../lib/studioDefaults';

const STYLES = [
  'Cinematic Studio',
  'Commercial Product',
  'Khmer Heritage Art',
  'Minimalist Ad',
  '3D Isometric',
  'Anime Editorial',
];

const ASPECT_RATIOS: Array<'1:1' | '16:9' | '9:16' | '4:3' | '3:4'> = [
  '1:1',
  '9:16',
  '16:9',
  '4:3',
  '3:4',
];

export function ImageTool() {
  const {
    canCreate,
    availableCredits,
    generations,
    projects,
    getAuthHeaders,
    recordGenerationAndLog,
    language,
    openAuthModal,
  } = useStudio();

  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState<'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1'>(
    'gemini-3.1-flash-lite-image'
  );
  const [style, setStyle] = useState(STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '9:16' | '4:3' | '3:4'>('1:1');
  const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [projectId, setProjectId] = useState('');
  const [refImage, setRefImage] = useState<{
    preview: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const imageHistory = generations.filter((g) => g.category === 'image');
  const creditCost = model === 'gemini-nano-banana-2.1' ? 14 : 8;

  const handleUploadRef = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setRefImage({
        preview: dataUrl,
        base64,
        mimeType: file.type || 'image/png',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    if (!canCreate) {
      openAuthModal('login');
      return;
    }

    if (availableCredits < creditCost) {
      setError(
        language === 'km'
          ? 'សមតុល្យ Credits មិនគ្រប់គ្រាន់ទេ។'
          : 'Insufficient AI Credits for image generation.'
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          model,
          prompt,
          style,
          aspectRatio,
          imageSize,
          referenceImageBase64: refImage?.base64,
          referenceImageMimeType: refImage?.mimeType,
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
          category: 'image',
          toolType: refImage ? 'image-to-image' : 'text-to-image',
          model,
          prompt,
          aspectRatio,
          creditsUsed: 0,
          status: 'failed',
          endpoint: '/api/ai/image',
          statusCode: res.status,
          latencyMs: data.latencyMs || 0,
          errorMessage: data.error || 'Image generation failed',
          projectId: projectId || undefined,
        });
        throw new Error(data.error || 'Image generation failed.');
      }

      setResultUrl(data.mediaUrl);
      await recordGenerationAndLog({
        category: 'image',
        toolType: refImage ? 'image-to-image' : 'text-to-image',
        model: data.model || model,
        prompt,
        mediaUrl: data.mediaUrl,
        aspectRatio,
        creditsUsed: creditCost,
        status: 'completed',
        endpoint: '/api/ai/image',
        statusCode: 200,
        latencyMs: data.latencyMs || 1500,
        projectId: projectId || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate image.');
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async (url: string, id: string) => {
    const shareUrl = `${window.location.origin}${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Kiri AI Studio Creation', url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1800);
      }
    } catch {
      // Ignore user cancel
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Controls */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">
              {language === 'km' ? 'បង្កើត & កែសម្រួលរូបភាព AI' : 'AI Image Studio'}
            </h3>
            <span className="text-xs font-mono-tabular text-indigo-300">
              {creditCost} credits
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              {language === 'km' ? 'ការពិពណ៌នា (Prompt)' : 'Prompt'}
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              required
              placeholder={
                language === 'km'
                  ? 'ឧទាហរណ៍៖ ដបទឹកអប់ប្រណីតនៅលើថ្មធម្មជាតិ ពន្លឺ Studio...'
                  : 'Describe the image, lighting, subject, and mood...'
              }
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Image-to-Image Upload */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              {language === 'km'
                ? 'រូបភាពយោង (Image-to-Image / Edit - ជាជម្រើស)'
                : 'Reference Image (Image-to-Image / Edit - Optional)'}
            </label>
            <div className="flex items-center gap-3">
              <label className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-[#0F1219] border border-dashed border-[#333B52] hover:border-indigo-500 text-xs text-slate-300 flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="truncate">
                  {refImage ? 'Reference image loaded' : 'Upload source image'}
                </span>
                <input type="file" accept="image/*" onChange={handleUploadRef} className="hidden" />
              </label>
              {refImage && (
                <button
                  type="button"
                  onClick={() => setRefImage(null)}
                  className="px-3 py-2 rounded-lg bg-[#1E2433] text-xs text-slate-300 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Model</label>
              <select
                value={model}
                onChange={(e) =>
                  setModel(
                    e.target.value as 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1'
                  )
                }
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                <option value="gemini-3.1-flash-lite-image">Gemini Flash Image (8 cr)</option>
                <option value="gemini-nano-banana-2.1">Nano Banana 2.1 HD (14 cr)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Style</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                {STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Aspect Ratio */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Aspect Ratio</label>
            <div className="grid grid-cols-5 gap-1.5">
              {ASPECT_RATIOS.map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`py-2 rounded-lg text-xs font-mono-tabular border transition-colors ${
                    aspectRatio === ratio
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-[#0F1219] border-[#262C3D] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {model === 'gemini-nano-banana-2.1' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Resolution</label>
                <select
                  value={imageSize}
                  onChange={(e) => setImageSize(e.target.value as '1K' | '2K' | '4K')}
                  className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-100"
                >
                  <option value="1K">1K Standard</option>
                  <option value="2K">2K High-Res</option>
                  <option value="4K">4K Ultra</option>
                </select>
              </div>
            )}

            <div className={model === 'gemini-nano-banana-2.1' ? 'space-y-1.5' : 'col-span-2 space-y-1.5'}>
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

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Wand2 className="w-4 h-4" />
            {loading
              ? language === 'km'
                ? 'កំពុងបង្កើតរូបភាព...'
                : 'Generating Image...'
              : language === 'km'
              ? 'បង្កើតរូបភាព'
              : 'Generate Image'}
          </button>
        </form>

        {/* Output Preview */}
        <div className="lg:col-span-7 bg-[#161A23] border border-[#262C3D] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              {language === 'km' ? 'លទ្ធផលបង្ហាញ' : 'Preview Canvas'}
            </span>
            {resultUrl && (
              <div className="flex items-center gap-2">
                <a
                  href={`${resultUrl}?download=1`}
                  download="kiri-ai-image.png"
                  className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => handleShare(resultUrl, 'current')}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 text-xs text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {copiedId === 'current' ? 'Copied' : 'Share'}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-[340px] rounded-xl bg-[#0B0D12] border border-[#262C3D] overflow-hidden flex items-center justify-center">
            {resultUrl ? (
              <img
                src={resultUrl}
                alt={prompt || 'Generated AI visual'}
                referrerPolicy="no-referrer"
                className="max-h-[440px] w-auto object-contain"
              />
            ) : (
              <div className="text-center p-6 space-y-3">
                <img
                  src={SAMPLE_MEDIA_ASSETS.product}
                  alt="Studio Commercial Sample"
                  referrerPolicy="no-referrer"
                  className="w-64 h-44 object-cover rounded-lg mx-auto opacity-85 border border-[#262C3D]"
                />
                <p className="text-xs text-slate-400">
                  {language === 'km'
                    ? 'បញ្ចូល Prompt ដើម្បីបង្កើតរូបភាពថ្មី (Text-to-Image ឬ Image-to-Image)'
                    : 'Enter a prompt to generate commercial visuals, thumbnails, or edited photos.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Image Gallery */}
      <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-white">
            {language === 'km' ? 'វិចិត្រសាលរូបភាពរបស់អ្នក' : 'Your Image Gallery'}
          </h4>
          <span className="text-xs text-slate-400 font-mono-tabular">
            {imageHistory.length} items
          </span>
        </div>
        {imageHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <ImageIcon className="w-6 h-6 text-slate-600" />
            <span>
              {language === 'km'
                ? 'រូបភាពដែលអ្នកបង្កើតនឹងបង្ហាញនៅទីនេះ'
                : 'Generated images saved to your account will appear here.'}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {imageHistory.map((item) => (
              <div
                key={item.id}
                className="bg-[#0F1219] border border-[#262C3D] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-square bg-[#0B0D12] overflow-hidden">
                  {item.mediaUrl ? (
                    <img
                      src={item.mediaUrl}
                      alt={item.prompt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}
                </div>
                <div className="p-3 space-y-2">
                  <p className="text-xs text-slate-200 line-clamp-2">{item.prompt}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{item.aspectRatio || '1:1'}</span>
                    {item.mediaUrl && (
                      <a
                        href={`${item.mediaUrl}?download=1`}
                        download={`kiri-${item.id}.png`}
                        className="text-indigo-400 hover:text-indigo-300"
                      >
                        Download
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
