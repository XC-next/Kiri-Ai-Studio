import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Download,
  Play,
  Server,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

export function ApiToolsView() {
  const {
    providers,
    models,
    apiLogs,
    language,
    canCreate,
    getAuthHeaders,
    logApiCallOnly,
  } = useStudio();
  const [logFilter, setLogFilter] = useState<'all' | 'success' | 'error'>('all');

  // Live Endpoint Tester state
  const [testEndpoint, setTestEndpoint] = useState<'/api/ai/chat' | '/api/ai/translate'>(
    '/api/ai/chat'
  );
  const [testPrompt, setTestPrompt] = useState(
    'Summarize Kiri AI Studio capabilities in 2 concise sentences.'
  );
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState<{
    statusCode: number;
    latencyMs: number;
    body: string;
    ok: boolean;
  } | null>(null);

  const filteredLogs = apiLogs.filter((l) =>
    logFilter === 'all' ? true : l.status === logFilter
  );
  const errorCount = apiLogs.filter((l) => l.status === 'error').length;
  const successCount = apiLogs.length - errorCount;
  const successRate = apiLogs.length > 0 ? Math.round((successCount / apiLogs.length) * 100) : 100;
  const avgLatency =
    apiLogs.length > 0
      ? Math.round(apiLogs.reduce((acc, l) => acc + l.latencyMs, 0) / apiLogs.length)
      : 0;

  const modalityBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const log of apiLogs) {
      const cat = log.category || 'other';
      counts[cat] = (counts[cat] || 0) + 1;
    }
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const maxCount = entries.length > 0 ? entries[0][1] : 1;
    return { entries, maxCount };
  }, [apiLogs]);

  const handleExportCsv = () => {
    if (apiLogs.length === 0) return;
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const header = ['id', 'status', 'statusCode', 'endpoint', 'category', 'model', 'latencyMs', 'creditsUsed', 'errorMessage', 'createdAt'];
    const rows = apiLogs.map((l) =>
      [
        l.id,
        l.status,
        l.statusCode,
        l.endpoint,
        l.category,
        l.model,
        l.latencyMs,
        l.creditsUsed,
        l.errorMessage || '',
        typeof l.createdAt === 'string' ? l.createdAt : '',
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kiri-api-logs-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate || !testPrompt.trim()) return;
    setTestBusy(true);
    setTestResult(null);
    const start = performance.now();
    const modelId = testEndpoint === '/api/ai/chat' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
    const category = testEndpoint === '/api/ai/chat' ? 'chat' : 'translation';

    try {
      const headers = await getAuthHeaders();
      const payload =
        testEndpoint === '/api/ai/chat'
          ? {
              model: modelId,
              message: testPrompt.trim(),
              systemInstruction: 'Respond concisely as Kiri AI Studio API test.',
            }
          : {
              text: testPrompt.trim(),
              sourceLang: 'English',
              targetLang: 'Khmer',
              mode: 'standard',
            };
      const res = await fetch(testEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      const latencyMs = Math.round(performance.now() - start);
      setTestResult({
        statusCode: res.status,
        latencyMs,
        ok: res.ok,
        body: JSON.stringify(data, null, 2),
      });
      await logApiCallOnly({
        provider: 'Google Gemini',
        model: modelId,
        endpoint: testEndpoint,
        category,
        statusCode: res.status,
        status: res.ok ? 'success' : 'error',
        latencyMs,
        creditsUsed: 0,
        errorMessage: res.ok ? undefined : data?.error || 'API test error',
      });
    } catch (err) {
      const latencyMs = Math.round(performance.now() - start);
      const message = err instanceof Error ? err.message : 'Request failed';
      setTestResult({
        statusCode: 500,
        latencyMs,
        ok: false,
        body: JSON.stringify({ error: message }, null, 2),
      });
      await logApiCallOnly({
        provider: 'Google Gemini',
        model: modelId,
        endpoint: testEndpoint,
        category,
        statusCode: 500,
        status: 'error',
        latencyMs,
        creditsUsed: 0,
        errorMessage: message,
      });
    } finally {
      setTestBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {language === 'km' ? 'សំណើ API សរុប' : 'Total API Requests'}
          </div>
          <div className="mt-1 text-2xl font-semibold text-white font-mono-tabular">
            {apiLogs.length}
          </div>
        </div>
        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {language === 'km' ? 'អត្រាជោគជ័យ' : 'Success Rate'}
          </div>
          <div className="mt-1 text-2xl font-semibold text-emerald-400 font-mono-tabular">
            {successRate}%
          </div>
        </div>
        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {language === 'km' ? 'ល្បឿនឆ្លើយតបមធ្យម' : 'Average Latency'}
          </div>
          <div className="mt-1 text-2xl font-semibold text-white font-mono-tabular">
            {avgLatency} ms
          </div>
        </div>
        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {language === 'km' ? 'កំហុស API (Errors)' : 'Monitored Errors'}
          </div>
          <div className="mt-1 text-2xl font-semibold text-rose-400 font-mono-tabular">
            {errorCount}
          </div>
        </div>
      </div>

      {/* Usage & Modality Telemetry Breakdown + Live Endpoint Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-400" />
              {language === 'km' ? 'ស្ថិតិការប្រើប្រាស់តាមប្រភេទ' : 'Usage & Modality Telemetry'}
            </h3>
            <span className="text-xs text-slate-400 font-mono-tabular">
              {successCount}/{apiLogs.length} ok
            </span>
          </div>

          {/* Success Ratio Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Overall Delivery Health</span>
              <span className="font-mono-tabular text-emerald-400">{successRate}%</span>
            </div>
            <div className="h-2 w-full rounded bg-[#0F1219] border border-[#262C3D] overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${successRate}%` }}
              />
              {errorCount > 0 && (
                <div
                  className="h-full bg-rose-500 transition-all"
                  style={{ width: `${100 - successRate}%` }}
                />
              )}
            </div>
          </div>

          {/* Per-Category Count Bars */}
          <div className="space-y-2.5 pt-1">
            {modalityBreakdown.entries.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Run an AI generation or endpoint test to populate modality telemetry.
              </div>
            ) : (
              modalityBreakdown.entries.map(([cat, count]) => {
                const pct = Math.max(8, Math.round((count / modalityBreakdown.maxCount) * 100));
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 capitalize">{cat}</span>
                      <span className="font-mono-tabular text-indigo-300">{count} req</span>
                    </div>
                    <div className="h-1.5 w-full rounded bg-[#0F1219] overflow-hidden">
                      <div
                        className="h-full rounded bg-gradient-to-r from-indigo-600 to-blue-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Live Authenticated Endpoint Tester */}
        <form
          onSubmit={handleRunTest}
          className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-indigo-400" />
              {language === 'km' ? 'សាកល្បង Endpoint ផ្ទាល់' : 'Live Endpoint Tester'}
            </h3>
            <span className="text-[11px] text-slate-400">Server-side authenticated</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={testEndpoint}
              onChange={(e) =>
                setTestEndpoint(e.target.value as '/api/ai/chat' | '/api/ai/translate')
              }
              className="bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-white font-mono-tabular"
            >
              <option value="/api/ai/chat">/api/ai/chat</option>
              <option value="/api/ai/translate">/api/ai/translate</option>
            </select>
            <input
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              maxLength={500}
              placeholder="Enter test prompt..."
              className="sm:col-span-2 bg-[#0B0D12] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              {canCreate
                ? 'Uses your active verified session token automatically.'
                : 'Sign in or verify Telegram session to run live requests.'}
            </span>
            <button
              type="submit"
              disabled={!canCreate || testBusy || !testPrompt.trim()}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-40 text-xs font-medium text-white whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              {testBusy ? 'Testing...' : 'Send POST'}
            </button>
          </div>

          {testResult && (
            <div className="bg-[#0B0D12] border border-[#262C3D] rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono-tabular">
                <span className={testResult.ok ? 'text-emerald-400' : 'text-rose-400'}>
                  HTTP {testResult.statusCode}
                </span>
                <span className="text-slate-400">{testResult.latencyMs} ms</span>
              </div>
              <pre className="text-[11px] text-slate-300 font-mono-tabular overflow-x-auto max-h-36 whitespace-pre-wrap break-words">
                {testResult.body}
              </pre>
            </div>
          )}
        </form>
      </div>

      {/* Providers & Model Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-400" />
              AI Providers Registry
            </h3>
            <span className="text-xs text-slate-400">Managed on server</span>
          </div>
          <div className="divide-y divide-[#262C3D]">
            {providers.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">{p.name}</div>
                  <div className="text-xs text-slate-400 font-mono-tabular truncate">
                    {p.endpoint}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {p.capabilities.join(' · ')}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`text-xs font-medium ${
                      p.status === 'operational'
                        ? 'text-emerald-400'
                        : p.status === 'degraded'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {p.status}
                  </span>
                  <div className="text-[11px] text-slate-500 font-mono-tabular">
                    ~{p.latencyTargetMs} ms
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-400" />
              Active Model Configuration
            </h3>
            <span className="text-xs text-slate-400 font-mono-tabular">
              {models.filter((m) => m.enabled).length} active
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#262C3D] text-slate-400">
                  <th className="py-2 pr-3 font-medium">Model</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 text-right font-medium">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262C3D]">
                {models.map((m) => (
                  <tr key={m.id} className="hover:bg-[#1C212E]">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-100">{m.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono-tabular">{m.id}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300 capitalize">{m.category}</td>
                    <td className="py-2.5 text-right font-mono-tabular text-indigo-300">
                      {m.creditCost} cr
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Request & Error Logs */}
      <div className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-400" />
            Request & Error Monitoring Logs
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={apiLogs.length === 0}
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#262C3D] hover:border-indigo-500 disabled:opacity-40 text-xs text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0F1219] border border-[#262C3D]">
              {(['all', 'success', 'error'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLogFilter(f)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize ${
                    logFilter === f ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No API request logs recorded for this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#262C3D] text-slate-400">
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Endpoint</th>
                  <th className="py-2 pr-3 font-medium">Model</th>
                  <th className="py-2 pr-3 text-right font-medium">Latency</th>
                  <th className="py-2 text-right font-medium">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262C3D]">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#1C212E]">
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {log.status === 'success' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span className="font-mono-tabular">{log.statusCode}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-400">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span className="font-mono-tabular">{log.statusCode}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-mono-tabular text-slate-200">{log.endpoint}</div>
                      {log.errorMessage && (
                        <div className="text-[11px] text-rose-300 truncate max-w-xs">
                          {log.errorMessage}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300 font-mono-tabular">{log.model}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-tabular text-slate-300">
                      {log.latencyMs} ms
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular text-indigo-300">
                      {log.creditsUsed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
