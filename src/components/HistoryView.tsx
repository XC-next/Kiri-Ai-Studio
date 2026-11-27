import React, { useState } from 'react';
import { Download, Folder, Languages, Search, Trash2, Volume2 } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export function HistoryView() {
  const {
    generations,
    projects,
    deleteGeneration,
    deleteProject,
    assignGenerationToProject,
    sendToTool,
    language,
  } = useStudio();

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = generations.filter((g) => {
    const matchesCat = categoryFilter === 'all' || g.category === categoryFilter;
    const matchesProj = projectFilter === 'all' || (g.projectId || '') === projectFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      g.prompt.toLowerCase().includes(q) ||
      (g.outputText || '').toLowerCase().includes(q) ||
      g.model.toLowerCase().includes(q);
    return matchesCat && matchesProj && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Projects Section */}
      <section className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Folder className="w-4 h-4 text-indigo-400" />
            {language === 'km' ? 'ការគ្រប់គ្រងគម្រោង' : 'Projects'}
          </h2>
          <div className="flex items-center gap-3">
            {projectFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setProjectFilter('all')}
                className="text-xs text-indigo-400 hover:text-indigo-300"
              >
                {language === 'km' ? 'បង្ហាញគ្រប់គម្រោង' : 'Show all projects'}
              </button>
            )}
            <span className="text-xs text-slate-400 font-mono-tabular">
              {projects.length} projects
            </span>
          </div>
        </div>

        {projects.length === 0 ? (
          <p className="text-xs text-slate-500">
            {language === 'km'
              ? 'មិនទាន់មានគម្រោងនៅឡើយទេ។'
              : 'No saved projects yet.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map((p) => {
              const isSelected = projectFilter === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => setProjectFilter(isSelected ? 'all' : p.id)}
                  className={`rounded-lg p-3.5 flex items-start justify-between gap-3 cursor-pointer border transition-colors ${
                    isSelected
                      ? 'bg-[#1D2333] border-indigo-500'
                      : 'bg-[#0F1219] border-[#262C3D] hover:border-slate-500'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{p.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                      {p.category} · {p.itemCount} items · {p.status}
                    </div>
                    {p.description && (
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{p.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (projectFilter === p.id) setProjectFilter('all');
                      void deleteProject(p.id);
                    }}
                    aria-label="Delete project"
                    className="p-1.5 text-slate-500 hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Generation History */}
      <section className="bg-[#161A23] border border-[#262C3D] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">
            {language === 'km' ? 'ប្រវត្តិការបង្កើតមាតិកា' : 'Generation History'}
          </h2>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {projects.length > 0 && (
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                aria-label="Filter by project"
                className="bg-[#0F1219] border border-[#262C3D] rounded-lg px-3 py-2 text-xs text-slate-200"
              >
                <option value="all">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={language === 'km' ? 'ស្វែងរក...' : 'Search history...'}
                className="w-full bg-[#0F1219] border border-[#262C3D] rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['all', 'image', 'voice', 'tts', 'translation', 'video'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${
                categoryFilter === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[#0F1219] border border-[#262C3D] text-slate-300 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            {language === 'km'
              ? 'មិនមានទិន្នន័យត្រូវនឹងការស្វែងរកទេ។'
              : 'No saved generations match this filter.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="bg-[#0F1219] border border-[#262C3D] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="text-indigo-400 font-medium capitalize">{item.category}</span>
                    <span>·</span>
                    <span>{item.toolType}</span>
                    <span>·</span>
                    <span className="font-mono-tabular">{item.model}</span>
                    <span>·</span>
                    <span className="font-mono-tabular">{item.creditsUsed} cr</span>
                  </div>
                  <div className="text-sm text-white font-medium break-words">{item.prompt}</div>
                  {item.outputText && (
                    <p className="text-xs text-slate-300 line-clamp-3 whitespace-pre-wrap">
                      {item.outputText}
                    </p>
                  )}
                  {item.mediaUrl && (item.category === 'voice' || item.category === 'tts') && (
                    <audio controls src={item.mediaUrl} className="mt-2 w-full max-w-sm" />
                  )}
                  {item.mediaUrl && item.category === 'video' && (
                    <video
                      controls
                      src={item.mediaUrl}
                      className="mt-2 max-h-48 w-auto rounded-lg border border-[#262C3D]"
                    />
                  )}
                  {item.mediaUrl && item.category === 'image' && (
                    <img
                      src={item.mediaUrl}
                      alt={item.prompt}
                      referrerPolicy="no-referrer"
                      className="mt-2 h-28 w-auto rounded-lg border border-[#262C3D] object-cover"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {projects.length > 0 && (
                    <select
                      value={item.projectId || ''}
                      onChange={(e) => void assignGenerationToProject(item.id, e.target.value)}
                      aria-label="Assign to project"
                      className="bg-[#161A23] border border-[#262C3D] rounded-lg px-2.5 py-2 text-xs text-slate-300 max-w-[160px]"
                    >
                      <option value="">Unassigned</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  )}
                  {item.outputText && (
                    <>
                      <button
                        type="button"
                        onClick={() => sendToTool('tts', item.outputText || '')}
                        className="px-2.5 py-2 rounded-lg bg-[#161A23] border border-[#262C3D] hover:border-indigo-500 text-xs text-indigo-300 inline-flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        TTS
                      </button>
                      <button
                        type="button"
                        onClick={() => sendToTool('translation', item.outputText || '')}
                        className="px-2.5 py-2 rounded-lg bg-[#161A23] border border-[#262C3D] hover:border-indigo-500 text-xs text-slate-300 inline-flex items-center gap-1"
                      >
                        <Languages className="w-3.5 h-3.5" />
                        Translate
                      </button>
                    </>
                  )}
                  {item.mediaUrl && (
                    <a
                      href={`${item.mediaUrl}?download=1`}
                      download={`kiri-${item.id}`}
                      className="px-3 py-2 rounded-lg bg-[#161A23] border border-[#262C3D] hover:border-indigo-500 text-xs text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Save
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteGeneration(item.id)}
                    aria-label="Delete history item"
                    className="p-2 rounded-lg bg-[#161A23] border border-[#262C3D] hover:border-rose-500 text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
