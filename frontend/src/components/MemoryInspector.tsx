import React, { useState } from "react";
import { Database, Clock, RefreshCw, Key, MessageSquare, AlertCircle } from "lucide-react";

interface SessionMetadata {
  session_id: string;
  created_at: number;
  last_active: number;
  summary: string;
  tool_calls_count: number;
  avg_response_time: number;
  ttl_display: string;
  most_used_tool: string;
  execution_count?: number;
  tool_stats?: Record<string, number>;
}

interface Message {
  role: string;
  content: string;
  type: string;
  tool_calls?: any[];
  tool_call_id?: string;
  name?: string;
}

interface MemoryInspectorProps {
  sessionId: string;
  metadata: SessionMetadata | null;
  rawMessages: Message[];
  onRefresh: () => void;
}

export default function MemoryInspector({
  sessionId,
  metadata,
  rawMessages,
  onRefresh,
}: MemoryInspectorProps) {
  const [jsonTab, setJsonTab] = useState<"metadata" | "messages">("metadata");

  if (!sessionId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-[#0c0c12]">
        <Database size={24} className="text-gray-600 mb-2" />
        <p className="text-xs text-gray-500">
          No session selected. Start a chat session to inspect Redis memory.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0c0c12] p-4 overflow-y-auto">
      {/* Title Header */}
      <div className="flex justify-between items-center border-b border-[#1e1e24] pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Database className="text-emerald-400" size={16} />
          <h2 className="text-sm font-semibold text-white uppercase tracking-wider">
            Memory Inspector
          </h2>
        </div>
        <button
          onClick={onRefresh}
          className="p-1.5 rounded hover:bg-[#1a1a24] text-gray-400 hover:text-gray-200 transition-colors"
          title="Refresh memory state"
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Expiration Card & General Metadata */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="bg-[#101016] border border-[#1e1e24] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">
            <Clock size={11} />
            Session TTL
          </div>
          <div className="text-lg font-mono font-bold text-cyan-400 leading-tight">
            {metadata?.ttl_display || "Calculating..."}
          </div>
          <div className="text-[9px] text-gray-600 font-mono mt-1">
            Expires in 24 hours
          </div>
        </div>

        <div className="bg-[#101016] border border-[#1e1e24] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">
            <Key size={11} />
            Redis Keys
          </div>
          <div className="text-[10px] font-mono text-gray-400 space-y-0.5 truncate">
            <div>chat:{sessionId.substring(0, 8)}...</div>
            <div>metadata:{sessionId.substring(0, 8)}...</div>
          </div>
          <div className="text-[9px] text-gray-600 font-mono mt-1">
            Active keys in DB
          </div>
        </div>
      </div>

      {/* Memory Summary Card */}
      <div className="bg-[#101016] border border-[#1e1e24] rounded-xl p-4 mb-4">
        <div className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5 font-mono">
          <MessageSquare size={12} className="text-indigo-400" />
          LLM Summarized Context
        </div>
        {metadata?.summary ? (
          <p className="text-xs text-gray-300 leading-relaxed italic bg-[#09090d] p-3 rounded-lg border border-[#1c1c24]">
            {metadata.summary}
          </p>
        ) : (
          <div className="text-xs text-gray-500 italic flex items-center gap-1.5 bg-[#09090d] p-3 rounded-lg border border-[#1a1a24]">
            <AlertCircle size={13} className="text-gray-600" />
            No summarization triggered yet. Context size is within limits.
          </div>
        )}
      </div>

      {/* Raw Data Toggle Tab */}
      <div className="flex-1 flex flex-col bg-[#101016] border border-[#1e1e24] rounded-xl overflow-hidden min-h-[300px]">
        <div className="flex border-b border-[#1e1e24] bg-[#0c0c12] text-xs">
          <button
            onClick={() => setJsonTab("metadata")}
            className={`flex-1 py-2 font-semibold transition-all border-b-2 ${
              jsonTab === "metadata"
                ? "border-emerald-500 text-white"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            Session Metadata JSON
          </button>
          <button
            onClick={() => setJsonTab("messages")}
            className={`flex-1 py-2 font-semibold transition-all border-b-2 ${
              jsonTab === "messages"
                ? "border-emerald-500 text-white"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            Raw Messages JSON
          </button>
        </div>

        <div className="flex-1 p-3 bg-[#08080c] font-mono text-[10px] text-emerald-400 overflow-y-auto max-h-[400px]">
          {jsonTab === "metadata" ? (
            <pre className="whitespace-pre">
              {metadata ? JSON.stringify(metadata, null, 2) : "Loading metadata..."}
            </pre>
          ) : (
            <pre className="whitespace-pre">
              {rawMessages.length > 0
                ? JSON.stringify(rawMessages, null, 2)
                : "[]"}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
