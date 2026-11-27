import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { saveMediaAsset } from './mediaStore.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiRouteError(
      400,
      'GEMINI_API_KEY is not configured. Add your key in AI Studio Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class AiRouteError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function normalizeGeminiError(error: unknown): AiRouteError {
  if (error instanceof AiRouteError) return error;
  const raw = error instanceof Error ? error.message : String(error);

  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return new AiRouteError(
      403,
      'Gemini API key permission error. Please verify your GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return new AiRouteError(
      429,
      'Quota limit reached or this model requires a billing-enabled API key in Settings > Secrets.'
    );
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return new AiRouteError(404, `Requested Gemini model was not found: ${raw}`);
  }
  return new AiRouteError(500, raw || 'AI generation failed.');
}

const ALLOWED_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-3.1-flash-lite',
]);

export async function runChatGeneration(params: {
  model?: string;
  mode?: 'assistant' | 'code' | 'document' | 'khmer';
  message: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  documentText?: string;
  attachmentBase64?: string;
  attachmentMimeType?: string;
}) {
  const ai = getAiClient();
  const model = ALLOWED_TEXT_MODELS.has(params.model || '')
    ? (params.model as string)
    : 'gemini-4-hydrogen';

  const modeInstructions: Record<string, string> = {
    assistant:
      'You are Kiri AI Studio Personal Assistant. Respond clearly in the user’s language (Khmer or English), using structured formatting and practical guidance.',
    code:
      'You are Kiri AI Code Assistant. Write clean, production-grade TypeScript, React, Python, Rust, or Go code with concise architectural explanations.',
    document:
      'You are Kiri AI Document Analyst. Extract key findings, action items, summaries, and structured data accurately from the provided document or image.',
    khmer:
      'You are Kiri AI Khmer Specialist. Communicate in natural, polite, modern Khmer (ភាសាខ្មែរ) suitable for Cambodian creators and businesses.',
  };

  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];

  if (params.attachmentBase64 && params.attachmentMimeType) {
    parts.push({
      inlineData: {
        data: params.attachmentBase64,
        mimeType: params.attachmentMimeType,
      },
    });
  }

  let promptText = params.message;
  if (params.documentText?.trim()) {
    promptText = `Document Context:\n"""\n${params.documentText.slice(0, 18000)}\n"""\n\nUser Request:\n${params.message}`;
  }
  parts.push({ text: promptText });

  const contents = [
    ...(params.history || []).slice(-12).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts,
    },
  ];

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: modeInstructions[params.mode || 'assistant'] || modeInstructions.assistant,
      ...(model === 'gemini-4-hydrogen'
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : {}),
    },
  });

  return {
    text: response.text || '',
    model,
  };
}

export async function runChatStream(
  params: {
    model?: string;
    mode?: 'assistant' | 'code' | 'document' | 'khmer';
    message: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    documentText?: string;
    attachmentBase64?: string;
    attachmentMimeType?: string;
  },
  onChunk: (chunkText: string) => void
) {
  const ai = getAiClient();
  const model = ALLOWED_TEXT_MODELS.has(params.model || '')
    ? (params.model as string)
    : 'gemini-4-hydrogen';

  const modeInstructions: Record<string, string> = {
    assistant:
      'You are Kiri AI Studio Personal Assistant. Respond clearly in the user’s language (Khmer or English), using structured formatting and practical guidance.',
    code:
      'You are Kiri AI Code Assistant. Write clean, production-grade TypeScript, React, Python, Rust, or Go code with concise architectural explanations.',
    document:
      'You are Kiri AI Document Analyst. Extract key findings, action items, summaries, and structured data accurately from the provided document or image.',
    khmer:
      'You are Kiri AI Khmer Specialist. Communicate in natural, polite, modern Khmer (ភាសាខ្មែរ) suitable for Cambodian creators and businesses.',
  };

  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];

  if (params.attachmentBase64 && params.attachmentMimeType) {
    parts.push({
      inlineData: {
        data: params.attachmentBase64,
        mimeType: params.attachmentMimeType,
      },
    });
  }

  let promptText = params.message;
  if (params.documentText?.trim()) {
    promptText = `Document Context:\n"""\n${params.documentText.slice(0, 18000)}\n"""\n\nUser Request:\n${params.message}`;
  }
  parts.push({ text: promptText });

  const contents = [
    ...(params.history || []).slice(-12).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts,
    },
  ];

  const stream = await ai.models.generateContentStream({
    model,
    contents,
    config: {
      systemInstruction: modeInstructions[params.mode || 'assistant'] || modeInstructions.assistant,
      ...(model === 'gemini-4-hydrogen'
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : {}),
    },
  });

  let fullText = '';
  for await (const chunk of stream) {
    const chunkText = chunk.text || '';
    if (chunkText) {
      fullText += chunkText;
      onChunk(chunkText);
    }
  }

  return {
    text: fullText,
    model,
  };
}

export async function runImageGeneration(params: {
  model?: string;
  prompt: string;
  style?: string;
  aspectRatio?: '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
  imageSize?: '1K' | '2K' | '4K';
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
}) {
  const ai = getAiClient();
  const model =
    params.model === 'gemini-nano-banana-2.1'
      ? 'gemini-nano-banana-2.1'
      : 'gemini-3.1-flash-lite-image';

  const styledPrompt = params.style
    ? `${params.prompt.trim()}. Visual style: ${params.style}. Clean commercial framing, sharp focus.`
    : params.prompt.trim();

  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];

  if (params.referenceImageBase64 && params.referenceImageMimeType) {
    parts.push({
      inlineData: {
        data: params.referenceImageBase64,
        mimeType: params.referenceImageMimeType,
      },
    });
  }
  parts.push({ text: styledPrompt });

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: {
      imageConfig: {
        aspectRatio: params.aspectRatio || '1:1',
        ...(model === 'gemini-nano-banana-2.1'
          ? { imageSize: params.imageSize || '1K' }
          : {}),
      },
    },
  });

  let mediaUrl = '';
  let mimeType = 'image/png';
  let caption = '';

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      mimeType = part.inlineData.mimeType || 'image/png';
      const buffer = Buffer.from(part.inlineData.data, 'base64');
      const saved = saveMediaAsset(buffer, mimeType);
      mediaUrl = saved.url;
    } else if (part.text) {
      caption += part.text;
    }
  }

  if (!mediaUrl) {
    throw new AiRouteError(502, 'Model did not return an image asset.');
  }

  return {
    mediaUrl,
    mimeType,
    caption: caption.trim(),
    model,
  };
}

export async function runVoiceGeneration(params: {
  mode: 'single' | 'dual';
  text: string;
  secondaryText?: string;
  voiceName?: string;
  secondaryVoiceName?: string;
  style?: string;
  language?: string;
}) {
  const ai = getAiClient();
  const primaryVoice = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'].includes(
    params.voiceName || ''
  )
    ? (params.voiceName as string)
    : 'Kore';
  const secondaryVoice = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'].includes(
    params.secondaryVoiceName || ''
  )
    ? (params.secondaryVoiceName as string)
    : 'Puck';

  if (params.mode === 'dual' && params.secondaryText?.trim()) {
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Host: ${params.text.trim()}`,
              speechMetadata: {
                speaker: 'Host',
                style: params.style || 'Warm, articulate studio presenter',
              },
            },
            {
              text: `Guest: ${params.secondaryText.trim()}`,
              speechMetadata: {
                speaker: 'Guest',
                style: 'Engaging, conversational co-host',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: 'Host',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: primaryVoice } },
              },
              {
                speaker: 'Guest',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: secondaryVoice } },
              },
            ],
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new AiRouteError(502, 'Voice model did not return audio bytes.');
    }
    const saved = saveMediaAsset(Buffer.from(base64Audio, 'base64'), 'audio/wav');
    return { mediaUrl: saved.url, model: 'gemini-3.8-flash-tts' };
  }

  const styleLine = [
    params.style || 'Clear, natural studio voiceover',
    params.language ? `Spoken language: ${params.language}` : '',
  ]
    .filter(Boolean)
    .join('. ');

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: params.text.trim(),
            speechMetadata: {
              style: styleLine,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: primaryVoice },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new AiRouteError(502, 'TTS model did not return audio bytes.');
  }
  const saved = saveMediaAsset(Buffer.from(base64Audio, 'base64'), 'audio/wav');
  return { mediaUrl: saved.url, model: 'gemini-3.8-flash-lite-tts' };
}

export async function runTranslation(params: {
  sourceLang: string;
  targetLang: string;
  mode: 'text' | 'document' | 'subtitle';
  content: string;
}) {
  const ai = getAiClient();

  const instructionsByMode: Record<string, string> = {
    text: `Translate accurately and naturally from ${params.sourceLang} to ${params.targetLang}. Preserve tone, cultural nuance (especially Khmer politeness and idioms), and return only the translated text.`,
    document: `Translate this structured document from ${params.sourceLang} to ${params.targetLang}. Preserve headings, bullet lists, numbers, and professional terminology.`,
    subtitle: `Translate these SRT/VTT video subtitles from ${params.sourceLang} to ${params.targetLang}. CRITICAL: Keep every sequence number and timestamp line (e.g. 00:00:01,000 --> 00:00:04,500) 100% unchanged. Translate only the spoken dialogue lines cleanly for on-screen readability.`,
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: params.content,
    config: {
      systemInstruction: instructionsByMode[params.mode] || instructionsByMode.text,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return {
    translatedText: response.text || '',
    model: 'gemini-4-hydrogen',
  };
}

export async function runVideoSuite(params: {
  action: 'text_to_video' | 'image_to_video' | 'script' | 'subtitles' | 'summary' | 'translate_video';
  prompt: string;
  aspectRatio?: '16:9' | '9:16';
  duration?: string;
  resolution?: '360p' | '720p' | '1080p';
  platform?: 'tiktok' | 'youtube' | 'ads';
  language?: string;
  imageBase64?: string;
  imageMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
}) {
  const ai = getAiClient();

  if (params.action === 'text_to_video' || params.action === 'image_to_video') {
    const inputPayload =
      params.action === 'image_to_video' && params.imageBase64
        ? [
            {
              type: 'image' as const,
              mime_type: params.imageMimeType || 'image/png',
              data: params.imageBase64,
            },
            {
              type: 'text' as const,
              text: params.prompt,
            },
          ]
        : params.prompt;

    const interaction = await ai.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: inputPayload,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: params.aspectRatio || '16:9',
          duration: params.duration || '6s',
          resolution: params.resolution || '720p',
        },
      },
      { timeout: 300000 }
    );

    const videoPart = interaction.output_video;
    if (!videoPart?.data) {
      throw new AiRouteError(502, 'Video generation did not return video output.');
    }

    const saved = saveMediaAsset(Buffer.from(videoPart.data, 'base64'), 'video/mp4');
    return {
      mediaUrl: saved.url,
      outputText: 'Video clip generated successfully.',
      model: 'gemini-omni-1.2-flash',
    };
  }

  if (params.action === 'subtitles' && params.audioBase64) {
    const transcription = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.audioMimeType || 'audio/mp3',
              data: params.audioBase64,
            },
          },
          {
            text: `Transcribe this audio and format it as clean SRT subtitles with timestamps in ${params.language || 'Khmer/English'}.`,
          },
        ],
      },
    });

    return {
      outputText: transcription.text || '',
      model: 'gemini-3.5-transcribe',
    };
  }

  if (params.action === 'translate_video') {
    const targetLang = params.language || 'Khmer';
    let sourceContent = params.prompt;

    if (params.audioBase64) {
      const transcription = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: params.audioMimeType || 'audio/mp3',
                data: params.audioBase64,
              },
            },
            {
              text: 'Transcribe all spoken dialogue accurately with timestamps in SRT format.',
            },
          ],
        },
      });
      const transcribed = transcription.text || '';
      sourceContent = [transcribed, params.prompt].filter(Boolean).join('\n\n');
    }

    if (!sourceContent.trim()) {
      throw new AiRouteError(400, 'Please provide a video transcript, SRT, or audio file to translate.');
    }

    const localized = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: sourceContent.slice(0, 16000),
      config: {
        systemInstruction: `You are Kiri AI Video Localization Producer. Translate and adapt the provided video dialogue/transcript into natural ${targetLang}. Output two clear sections:\n1) Localized Voiceover / Dubbing Script (ready to speak naturally in ${targetLang})\n2) Timed .SRT Subtitles in ${targetLang} (preserving existing timestamps or generating clean 3-second SRT intervals).`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return {
      outputText: localized.text || '',
      model: params.audioBase64 ? 'gemini-3.5-transcribe + gemini-4-hydrogen' : 'gemini-4-hydrogen',
    };
  }

  const systemPrompts: Record<string, string> = {
    script: `You are an expert ${params.platform || 'TikTok & YouTube'} Video Director. Write a complete production script in ${params.language || 'Khmer and English'} including: 1) 3-Second Viral Hook, 2) Scene-by-Scene Visual & Camera Directions, 3) Voiceover Narration, 4) On-Screen Captions, and 5) Call-to-Action.`,
    subtitles: `Convert the provided script or spoken dialogue into valid, properly timed SRT subtitle format (00:00:00,000 --> 00:00:03,000) in ${params.language || 'Khmer'}. Return valid SRT blocks ready to download.`,
    summary: `Analyze this video script/transcript and produce an executive summary in ${params.language || 'Khmer & English'}: Key Takeaways, Chapter Breakdown with estimated timestamps, and Social Repurposing Hooks.`,
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: params.prompt,
    config: {
      systemInstruction: systemPrompts[params.action] || systemPrompts.script,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return {
    outputText: response.text || '',
    model: 'gemini-4-hydrogen',
  };
}

export async function runMusicGeneration(params: {
  prompt: string;
  mood?: string;
}) {
  const ai = getAiClient();
  const model = 'lyria-3-clip-preview';
  const fullPrompt = params.mood
    ? `${params.prompt.trim()}. Musical mood & arrangement: ${params.mood}.`
    : params.prompt.trim();

  const stream = await ai.models.generateContentStream({
    model,
    contents: fullPrompt,
  });

  const audioChunks: Buffer[] = [];
  let lyrics = '';
  let mimeType = 'audio/mpeg';

  for await (const chunk of stream) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) continue;
    for (const part of parts) {
      if (part.inlineData?.data) {
        if (audioChunks.length === 0 && part.inlineData.mimeType) {
          mimeType = part.inlineData.mimeType;
        }
        audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
      }
      if (part.text) {
        lyrics += part.text;
      }
    }
  }

  if (audioChunks.length === 0) {
    throw new AiRouteError(502, 'Music model did not return audio bytes.');
  }

  const saved = saveMediaAsset(Buffer.concat(audioChunks), mimeType);
  return {
    mediaUrl: saved.url,
    mimeType,
    lyrics: lyrics.trim(),
    model,
  };
}
