import React from 'react';
import {
  Cpu,
  Film,
  Image as ImageIcon,
  Languages,
  Layers,
  MessageSquare,
  Mic,
  Volume2,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { t } from '../lib/i18n';
import { CreateToolTab, ToolCategoryId } from '../types/studio';
import { ApiToolsView } from './tools/ApiToolsView';
import { ChatTool } from './tools/ChatTool';
import { ImageTool } from './tools/ImageTool';
import { TranslateTool } from './tools/TranslateTool';
import { TtsTool } from './tools/TtsTool';
import { VideoTool } from './tools/VideoTool';
import { VoiceTool } from './tools/VoiceTool';
import { WorkflowTool } from './tools/WorkflowTool';

const TOOL_TABS: Array<{
  id: CreateToolTab;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'chat', icon: MessageSquare },
  { id: 'image', icon: ImageIcon },
  { id: 'voice', icon: Mic },
  { id: 'tts', icon: Volume2 },
  { id: 'translation', icon: Languages },
  { id: 'video', icon: Film },
  { id: 'workflows', icon: Layers },
  { id: 'api', icon: Cpu },
];

export function CreateStudioView() {
  const { activeTool, setActiveTool, language } = useStudio();
  const dict = t(language);

  return (
    <div className="space-y-5">
      {/* Segmented Tool Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#161A23] border border-[#262C3D]">
          {TOOL_TABS.map((tab) => {
            const Icon = tab.icon;
            const label =
              tab.id === 'workflows'
                ? language === 'km'
                  ? 'ឈុតយុទ្ធនាការ'
                  : 'Campaign Kits'
                : dict.tools[tab.id as ToolCategoryId].title;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTool(tab.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTool === tab.id
                    ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-[#1E2433]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Studio Workspace */}
      <div>
        {activeTool === 'chat' && <ChatTool />}
        {activeTool === 'image' && <ImageTool />}
        {activeTool === 'voice' && <VoiceTool />}
        {activeTool === 'tts' && <TtsTool />}
        {activeTool === 'translation' && <TranslateTool />}
        {activeTool === 'video' && <VideoTool />}
        {activeTool === 'workflows' && <WorkflowTool />}
        {activeTool === 'api' && <ApiToolsView />}
      </div>
    </div>
  );
}
