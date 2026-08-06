import React from "react";
import { MessageSquare, Plus, Trash2, Database, ShieldAlert, Cpu } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface Session {
  session_id: string;
  created_at: float;
  last_active: float;
  summary: string;
  tool_calls_count: number;
  avg_response_time: number;
  ttl_display: string;
  most_used_tool: string;
}

interface SidebarProps {
  sessions: Session[];
  currentSessionId: string;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onDeleteSession: (id: string) => void;
  redisStatus: string;
  openaiStatus: string;
}

export default function Sidebar({
  sessions,
  currentSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  redisStatus,
  openaiStatus,
}: SidebarProps) {
  const isRedisHealthy = redisStatus === "healthy";
  const isOpenaiHealthy = openaiStatus === "healthy";

  return (
    <aside className="w-72 bg-[#0c0c12] border-r border-[#1e1e24] flex flex-col h-full overflow-hidden select-none">
      {/* Header / Brand Logo */}
      <div className="p-4 border-b border-[#1e1e24] flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-emerald-500 to-cyan-500 flex items-center justify-center font-bold text-black shadow-md shadow-emerald-500/10">
          CF
        </div>
        <div>
          <h1 className="font-semibold text-white tracking-wide text-sm">CogniFlow AI</h1>
          <p className="text-[10px] text-gray-500 font-mono">Agentic ReAct Platform</p>
        </div>
      </div>

      {/* New Chat Button */}
      <div className="p-4">
        <button
          onClick={onNewChat}
          className="w-full py-2.5 px-4 rounded-lg bg-[#111116] hover:bg-[#1a1a24] text-white text-xs font-semibold flex items-center justify-center gap-2 border border-[#22222a] hover:border-emerald-500/50 transition-all shadow-sm group"
        >
          <Plus size={14} className="text-gray-400 group-hover:text-emerald-400 transition-colors" />
          <span>New Session</span>
        </button>
      </div>

      {/* Conversation History List */}
      <div className="flex-1 overflow-y-auto px-3 space-y-1">
        <div className="px-2 py-1.5 text-[10px] uppercase font-bold text-gray-500 tracking-wider">
          Sessions
        </div>
        
        {sessions.length === 0 ? (
          <div className="text-center py-8 text-xs text-gray-500">
            No active sessions
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {sessions.map((s) => {
              const isActive = s.session_id === currentSessionId;
              // Shorten long session IDs for readability
              const shortId = s.session_id.substring(0, 8) + "...";
              
              return (
                <motion.div
                  key={s.session_id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className={`group relative flex items-center justify-between rounded-lg p-3 cursor-pointer text-xs transition-all border ${
                    isActive
                      ? "bg-[#161622] border-emerald-500/30 text-white"
                      : "bg-transparent border-transparent text-gray-400 hover:bg-[#101016]/50 hover:text-gray-200"
                  }`}
                  onClick={() => onSelectSession(s.session_id)}
                >
                  <div className="flex items-start gap-2.5 overflow-hidden pr-6">
                    <MessageSquare
                      size={15}
                      className={`mt-0.5 shrink-0 ${isActive ? "text-emerald-400" : "text-gray-500 group-hover:text-gray-400"}`}
                    />
                    <div className="overflow-hidden leading-normal">
                      <div className="font-mono text-gray-300 font-medium truncate">
                        {shortId}
                      </div>
                      <div className="text-[10px] text-gray-500 truncate mt-0.5">
                        {s.summary ? s.summary : "No summary available"}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-[9px] font-mono">
                        <span className="bg-[#20202e] px-1 py-0.5 rounded text-gray-400 border border-[#2a2a3e]">
                          Calls: {s.tool_calls_count}
                        </span>
                        <span className="text-cyan-500">
                          Exp: {s.ttl_display}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(s.session_id);
                    }}
                    className="absolute right-2.5 opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[#2c2c3e] text-gray-500 hover:text-red-400 transition-all"
                  >
                    <Trash2 size={13} />
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      {/* Health Indicator Footer */}
      <div className="p-4 border-t border-[#1e1e24] bg-[#09090e] space-y-2.5 text-[11px]">
        {/* Redis Status */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-gray-400">
            <Database size={13} className={isRedisHealthy ? "text-emerald-400" : "text-red-400"} />
            <span>Redis Memory</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono">
            <div className={`w-1.5 h-1.5 rounded-full ${isRedisHealthy ? "bg-emerald-500" : "bg-red-500 animate-pulse"}`} />
            <span className={isRedisHealthy ? "text-emerald-400 font-semibold" : "text-red-400"}>
              {isRedisHealthy ? "Online" : "Offline"}
            </span>
          </div>
        </div>

        {/* OpenAI status */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-gray-400">
            <Cpu size={13} className={isOpenaiHealthy ? "text-cyan-400" : "text-amber-500"} />
            <span>OpenAI API</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono">
            <div className={`w-1.5 h-1.5 rounded-full ${isOpenaiHealthy ? "bg-cyan-500" : "bg-amber-500"}`} />
            <span className={isOpenaiHealthy ? "text-cyan-400 font-semibold" : "text-amber-500"}>
              {isOpenaiHealthy ? "Ready" : "Degraded"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
