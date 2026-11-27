import React, { useEffect, useState } from 'react';
import {
  Code2,
  FileText,
  Languages,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { ChatMessage } from '../../types/studio';

const CHAT_MODES = [
  { id: 'assistant', label: 'AI Assistant', labelKm: 'ជំនួយការទូទៅ', icon: MessageSquare },
  { id: 'khmer', label: 'Khmer Pro', labelKm: 'ភាសាខ្មែរ', icon: Languages },
  { id: 'code', label: 'Code Assistant', labelKm: 'ជំនួយការកូដ', icon: Code2 },
  { id: 'document', label: 'Document AI', labelKm: 'វិភាគឯកសារ', icon: FileText },
] as const;

const CHAT_MODELS = [
  { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', cost: 2 },
  { id: 'gemini-4-neon', name: 'Gemini 4 Neon (Pro)', cost: 5 },
  { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', cost: 1 },
];

export function ChatTool() {
  const {
    currentUser,
    canCreate,
    availableCredits,
    chats,
    createChat,
    deleteChat,
    fetchChatMessages,
    appendChatTurn,
    getAuthHeaders,
    logApiCallOnly,
    language,
    openAuthModal,
    sendToTool,
    toolPrefill,
    clearToolPrefill,
  } = useStudio();

  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionMessages, setSessionMessages] = useState<ChatMessage[]>([]);
  const [mode, setMode] = useState<'assistant' | 'code' | 'document' | 'khmer'>('assistant');
  const [model, setModel] = useState<string>('gemini-4-hydrogen');
  const [input, setInput] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [attachment, setAttachment] = useState<{
    name: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (toolPrefill?.tool === 'chat' && toolPrefill.text) {
      setInput(toolPrefill.text);
      clearToolPrefill();
    }
  }, [toolPrefill, clearToolPrefill]);

  useEffect(() => {
    if (!selectedChatId && chats.length > 0) {
      setSelectedChatId(chats[0].id);
    }
  }, [chats, selectedChatId]);

  useEffect(() => {
    if (!currentUser || !selectedChatId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const list = await fetchChatMessages(selectedChatId);
      if (!cancelled) {
        setMessages(list);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser, selectedChatId, fetchChatMessages]);

  const handleNewChat = async () => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    const created = await createChat({
      title: language === 'km' ? 'ការសន្ទនាថ្មី' : 'New Conversation',
      model,
      mode,
    });
    setSelectedChatId(created.id);
    setMessages([]);
    setError(null);
  };

  const handleDeleteChat = async (chatId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteChat(chatId);
    if (selectedChatId === chatId) {
      setSelectedChatId(null);
      setMessages([]);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('text/') || file.name.endsWith('.md') || file.name.endsWith('.json') || file.name.endsWith('.csv')) {
      const reader = new FileReader();
      reader.onload = () => {
        setDocumentText(String(reader.result || '').slice(0, 18000));
        setMode('document');
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      setAttachment({
        name: file.name,
        base64,
        mimeType: file.type || 'image/png',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleStopStream = () => {
    abortController?.abort();
  };

  const visibleMessages = currentUser ? messages : sessionMessages;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    if (!canCreate) {
      openAuthModal('login');
      return;
    }

    const activeModelInfo = CHAT_MODELS.find((m) => m.id === model) || CHAT_MODELS[0];
    if (availableCredits < activeModelInfo.cost) {
      setError(
        language === 'km'
          ? 'សមតុល្យ Credits មិនគ្រប់គ្រាន់ទេ។ សូមដំឡើងគម្រោង។'
          : 'Insufficient AI Credits. Please upgrade your plan.'
      );
      return;
    }

    setLoading(true);
    setStreamingText('');
    setError(null);

    const controller = new AbortController();
    setAbortController(controller);

    let chatId = selectedChatId;
    const userPrompt = input.trim();
    setInput('');

    let accumulatedText = '';
    let resolvedModel = model;
    let resolvedLatency = 0;

    try {
      const userMsgId = `msg_${Date.now()}_u`;
      if (currentUser) {
        if (!chatId) {
          const created = await createChat({
            title: userPrompt.slice(0, 60),
            model,
            mode,
          });
          chatId = created.id;
          setSelectedChatId(chatId);
        }
        const optimisticUserMsg: ChatMessage = {
          id: userMsgId,
          chatId,
          userId: currentUser.uid,
          role: 'user',
          content: userPrompt.slice(0, 30000),
          model,
        };
        setMessages((prev) => [...prev, optimisticUserMsg]);
      } else {
        setSessionMessages((prev) => [
          ...prev,
          {
            id: userMsgId,
            chatId: 'tg_session',
            userId: 'tg_guest',
            role: 'user',
            content: userPrompt,
            model,
          },
        ]);
      }

      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          mode,
          message: userPrompt,
          documentText,
          attachmentBase64: attachment?.base64,
          attachmentMimeType: attachment?.mimeType,
          history: visibleMessages.slice(-10).map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            text: m.content,
          })),
        }),
      });

      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
        await logApiCallOnly({
          provider: 'Google Gemini',
          model,
          endpoint: '/api/ai/chat/stream',
          category: 'chat',
          statusCode: res.status,
          status: 'error',
          latencyMs: 0,
          creditsUsed: 0,
          errorMessage: errPayload.error || 'Chat stream failed',
        });
        throw new Error(errPayload.error || 'Chat stream failed.');
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error('Streaming response body unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let streamError: string | null = null;
      let streamErrorCode = 500;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const evt = JSON.parse(jsonStr) as {
              type: 'chunk' | 'done' | 'error';
              text?: string;
              model?: string;
              latencyMs?: number;
              statusCode?: number;
              error?: string;
            };
            if (evt.type === 'chunk' && evt.text) {
              accumulatedText += evt.text;
              setStreamingText(accumulatedText);
            } else if (evt.type === 'done') {
              if (evt.text) accumulatedText = evt.text;
              if (evt.model) resolvedModel = evt.model;
              if (typeof evt.latencyMs === 'number') resolvedLatency = evt.latencyMs;
            } else if (evt.type === 'error') {
              streamError = evt.error || 'Stream error';
              streamErrorCode = evt.statusCode || 500;
              if (typeof evt.latencyMs === 'number') resolvedLatency = evt.latencyMs;
            }
          } catch {
            // Ignore partial JSON frame
          }
        }
      }

      if (streamError && !accumulatedText) {
        await logApiCallOnly({
          provider: 'Google Gemini',
          model,
          endpoint: '/api/ai/chat/stream',
          category: 'chat',
          statusCode: streamErrorCode,
          status: 'error',
          latencyMs: resolvedLatency,
          creditsUsed: 0,
          errorMessage: streamError,
        });
        throw new Error(streamError);
      }

      if (accumulatedText.trim()) {
        const botMsgId = `msg_${Date.now()}_a`;
        if (currentUser && chatId) {
          const updatedMsgs = await appendChatTurn(chatId, {
            userContent: userPrompt,
            assistantContent: accumulatedText.slice(0, 30000),
            model: resolvedModel,
            mode,
            creditsUsed: activeModelInfo.cost,
          });
          setMessages(updatedMsgs);
        } else {
          setSessionMessages((prev) => [
            ...prev,
            {
              id: botMsgId,
              chatId: 'tg_session',
              userId: 'tg_guest',
              role: 'assistant',
              content: accumulatedText.slice(0, 30000),
              model: resolvedModel,
            },
          ]);
        }

        await logApiCallOnly({
          provider: 'Google Gemini',
          model: resolvedModel,
          endpoint: '/api/ai/chat/stream',
          category: 'chat',
          statusCode: 200,
          status: 'success',
          latencyMs: resolvedLatency || 350,
          creditsUsed: activeModelInfo.cost,
        });
      }

      setAttachment(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (accumulatedText.trim()) {
          const botMsgId = `msg_${Date.now()}_a`;
          if (currentUser && chatId) {
            const updatedMsgs = await appendChatTurn(chatId, {
              userContent: userPrompt,
              assistantContent: accumulatedText.slice(0, 30000),
              model: resolvedModel,
              mode,
              creditsUsed: 0,
            });
            setMessages(updatedMsgs);
          } else {
            setSessionMessages((prev) => [
              ...prev,
              {
                id: botMsgId,
                chatId: 'tg_session',
                userId: 'tg_guest',
                role: 'assistant',
                content: accumulatedText.slice(0, 30000),
                model: resolvedModel,
              },
            ]);
          }
        }
      } else {
        setError(err instanceof Error ? err.message : 'Unable to send message.');
      }
    } finally {
      setLoading(false);
      setStreamingText('');
      setAbortController(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[620px]">
      {/* Chat History Sidebar */}
      <aside className="lg:col-span-3 bg-[#161A23] border border-[#262C3D] rounded-xl p-4 flex flex-col gap-3">
        <button
          type="button"
          onClick={handleNewChat}
          className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {language === 'km' ? 'ការសន្ទនាថ្មី' : 'New Conversation'}
        </button>

        <div className="text-xs font-medium text-slate-400 pt-1">
          {language === 'km' ? 'ប្រវត្តិការសន្ទនា' : 'Chat History'}
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[460px]">
          {chats.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              {language === 'km'
                ? 'មិនទាន់មានការសន្ទនាទេ'
                : 'No conversations yet.'}
            </p>
          ) : (
            chats.map((chat) => (
              <div
                key={chat.id}
                onClick={() => setSelectedChatId(chat.id)}
                className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
                  selectedChatId === chat.id
                    ? 'bg-[#222838] text-white border border-indigo-500/40'
                    : 'text-slate-300 hover:bg-[#1D2230] border border-transparent'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{chat.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {chat.mode} · {chat.messageCount} msgs
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteChat(chat.id, e)}
                  aria-label="Delete chat"
                  className="opacity-60 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-rose-400 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Workspace */}
      <section className="lg:col-span-9 bg-[#161A23] border border-[#262C3D] rounded-xl flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-[#262C3D] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#0F1219] p-1 rounded-lg border border-[#262C3D]">
            {CHAT_MODES.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    mode === m.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {language === 'km' ? m.labelKm : m.label}
                </button>
              );
            })}
          </div>

          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-label="Select AI Chat Model"
            className="bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            {CHAT_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.cost} cr)
              </option>
            ))}
          </select>
        </div>

        {/* Optional Document Context Box */}
        {mode === 'document' && (
          <div className="px-4 py-3 bg-[#11141C] border-b border-[#262C3D] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                {language === 'km'
                  ? 'បញ្ចូលអត្ថបទឯកសារ ឬផ្ទុកឡើង (.txt, .md, .csv)'
                  : 'Document Context (paste text or upload .txt / .md / .csv)'}
              </span>
              {documentText && (
                <button
                  type="button"
                  onClick={() => setDocumentText('')}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              value={documentText}
              onChange={(e) => setDocumentText(e.target.value)}
              rows={3}
              placeholder={
                language === 'km'
                  ? 'បិទភ្ជាប់ខ្លឹមសារឯកសារនៅទីនេះដើម្បីឱ្យ AI វិភាគ...'
                  : 'Paste document text here for analysis...'
              }
              className="w-full bg-[#0B0D12] border border-[#262C3D] rounded-lg p-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 p-4 space-y-4 overflow-y-auto max-h-[420px]">
          {visibleMessages.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4 space-y-3">
              <MessageSquare className="w-8 h-8 text-indigo-400" />
              <h3 className="text-base font-semibold text-white">
                {language === 'km'
                  ? 'ជំនួយការ Kiri AI ត្រៀមខ្លួនរួចរាល់'
                  : 'Kiri AI Assistant Ready'}
              </h3>
              <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                {language === 'km'
                  ? 'សួរជាភាសាខ្មែរ ឬអង់គ្លេស សរសេរ Script TikTok សរសេរកូដ ឬវិភាគឯកសារ។'
                  : 'Ask in Khmer or English, write creator scripts, debug code, or analyze uploaded documents.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {[
                  language === 'km'
                    ? 'សរសេរ Script TikTok ៣០វិនាទីសម្រាប់លក់កាហ្វេ'
                    : 'Write a 30s TikTok script for a specialty coffee shop',
                  language === 'km'
                    ? 'សរសេរកូដ React Tailwind Card ស្អាតមួយ'
                    : 'Build a clean TypeScript API rate limiter',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setInput(sample)}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500/60 text-xs text-slate-300 transition-colors"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            visibleMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-[#0F1219] border border-[#262C3D] text-slate-200'
                  }`}
                >
                  {msg.content}
                  {msg.role === 'assistant' && (
                    <div className="mt-2 pt-1.5 border-t border-[#262C3D] flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
                      <span className="font-mono-tabular">{msg.model || model}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => sendToTool('tts', msg.content)}
                          className="text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
                        >
                          <Volume2 className="w-3 h-3" />
                          To TTS
                        </button>
                        <button
                          type="button"
                          onClick={() => sendToTool('translation', msg.content)}
                          className="text-slate-400 hover:text-slate-200 inline-flex items-center gap-1"
                        >
                          <Languages className="w-3 h-3" />
                          Translate
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex justify-start">
              <div className="max-w-[85%] bg-[#0F1219] border border-indigo-500/40 rounded-xl px-4 py-3 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap">
                {streamingText ? (
                  <>
                    {streamingText}
                    <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-indigo-400" />
                  </>
                ) : (
                  <span className="text-xs text-slate-400">
                    {language === 'km' ? 'កំពុងគិត និងផ្សាយចម្លើយផ្ទាល់...' : 'Streaming response...'}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Input Composer */}
        <form onSubmit={handleSend} className="p-4 border-t border-[#262C3D] bg-[#11141C] space-y-2">
          {attachment && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#1C212E] border border-[#262C3D] text-xs text-slate-300">
              <span>{attachment.name}</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <label className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#161A23] border border-[#262C3D] hover:border-slate-500 text-slate-300 cursor-pointer shrink-0">
              <Paperclip className="w-4 h-4" />
              <input
                type="file"
                accept="image/*,.txt,.md,.csv,.json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend(e);
                }
              }}
              rows={2}
              placeholder={
                language === 'km'
                  ? 'វាយសំណួររបស់អ្នកជាភាសាខ្មែរ ឬអង់គ្លេស...'
                  : 'Ask anything in Khmer or English...'
              }
              className="flex-1 bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
            />
            {loading ? (
              <button
                type="button"
                onClick={handleStopStream}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium shrink-0 whitespace-nowrap"
              >
                {language === 'km' ? 'បញ្ឈប់' : 'Stop'}
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2 shrink-0 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {language === 'km' ? 'ផ្ញើ' : 'Send'}
                </span>
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
