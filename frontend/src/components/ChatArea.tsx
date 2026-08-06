import React, { useRef, useEffect, useState } from "react";
import { Send, Paperclip, Loader2, Sparkles, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import MarkdownRenderer from "./MarkdownRenderer";
import { motion } from "framer-motion";

interface Message {
  role: string;
  content: string;
  type: string;
  tool_calls?: any[];
}

interface ChatAreaProps {
  messages: Message[];
  streamingContent: string;
  isStreaming: boolean;
  onSendMessage: (text: string) => void;
  onUploadFile: (file: File) => Promise<boolean>;
  sessionExpired: boolean;
}

const SUGGESTIONS = [
  {
    title: "Multi-Tool Chaining",
    desc: "Calculate current UTC hour multiplied by 12.5",
    prompt: "Get the current time, find the current hour, and multiply that hour by 12.5. Show your steps."
  },
  {
    title: "Web Search & Reasoning",
    desc: "Find the latest Formula 1 champion",
    prompt: "Who won the most recent Formula 1 world championship? Where was the final race held?"
  },
  {
    title: "File Context Reading",
    desc: "Query document contents",
    prompt: "Read the uploaded file 'sample.txt' and summarize its key findings."
  }
];

export default function ChatArea({
  messages,
  streamingContent,
  isStreaming,
  onSendMessage,
  onUploadFile,
  sessionExpired
}: ChatAreaProps) {
  const [input, setInput] = useState("");
  const [uploadState, setUploadState] = useState<{ status: "idle" | "uploading" | "success" | "error"; msg: string }>({
    status: "idle",
    msg: ""
  });
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streamingContent]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isStreaming || sessionExpired) return;
    onSendMessage(input.trim());
    setInput("");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check size limit: 10MB
    if (file.size > 10 * 1024 * 1024) {
      setUploadState({ status: "error", msg: "File exceeds 10MB limit." });
      return;
    }

    setUploadState({ status: "uploading", msg: "Uploading file..." });
    const success = await onUploadFile(file);
    if (success) {
      setUploadState({ status: "success", msg: `Uploaded '${file.name}'` });
      setTimeout(() => setUploadState({ status: "idle", msg: "" }), 4000);
    } else {
      setUploadState({ status: "error", msg: "Upload failed." });
      setTimeout(() => setUploadState({ status: "idle", msg: "" }), 4000);
    }
  };

  const triggerUpload = () => {
    fileInputRef.current?.click();
  };

  // Filter messages to hide system and raw tool observation messages,
  // since tool details are displayed in the activity panel on the right.
  const visibleMessages = messages.filter(
    (m) => m.role === "user" || m.role === "assistant"
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-[#08080c] relative overflow-hidden">
      {/* Background Decorative Gradient grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f0f14_1px,transparent_1px),linear-gradient(to_bottom,#0f0f14_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none opacity-40" />

      {/* Messages Scroll Area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-6 py-6 space-y-6 relative z-10 scroll-smooth"
      >
        {visibleMessages.length === 0 && !streamingContent && (
          <div className="max-w-2xl mx-auto h-full flex flex-col justify-center py-12">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold text-white mb-2 flex items-center justify-center gap-2">
                <Sparkles className="text-emerald-400" size={24} />
                CogniFlow Autonomous Playground
              </h2>
              <p className="text-sm text-gray-400 max-w-md mx-auto">
                Type a question or load file attachments to see the ReAct Agent think, query, and chain operations in real time.
              </p>
            </div>

            {/* Suggestions cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SUGGESTIONS.map((s, idx) => (
                <div
                  key={idx}
                  onClick={() => setInput(s.prompt)}
                  className="p-4 rounded-xl bg-[#111116] border border-[#1e1e24] hover:border-emerald-500/30 cursor-pointer transition-all hover:translate-y-[-2px] group"
                >
                  <h3 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-1">
                    {s.title}
                  </h3>
                  <p className="text-xs text-gray-300 font-medium group-hover:text-white transition-colors">
                    {s.desc}
                  </p>
                  <p className="text-[10px] text-gray-500 font-mono mt-3 leading-relaxed truncate">
                    {s.prompt}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {visibleMessages.length > 0 && (
          <div className="max-w-3xl mx-auto space-y-6">
            {visibleMessages.map((m, idx) => {
              const isUser = m.role === "user";
              return (
                <div
                  key={idx}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-5 py-4 text-sm shadow-sm leading-relaxed border ${
                      isUser
                        ? "bg-[#181824] border-[#252538] text-white rounded-br-none"
                        : "bg-[#0f0f15] border-[#1d1d26] text-gray-200 rounded-bl-none"
                    }`}
                  >
                    {!isUser && (
                      <div className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider mb-2 font-mono flex items-center gap-1.5 border-b border-[#1f202e] pb-1">
                        <Sparkles size={11} />
                        CogniFlow Agent
                      </div>
                    )}
                    <MarkdownRenderer content={m.content} />
                  </div>
                </div>
              );
            })}

            {/* Streaming assistant message bubble */}
            {isStreaming && streamingContent && (
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl px-5 py-4 text-sm bg-[#0f0f15] border-[#1d1d26] text-gray-200 rounded-bl-none shadow-sm">
                  <div className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider mb-2 font-mono flex items-center gap-1.5 border-b border-[#1f202e] pb-1">
                    <Loader2 size={11} className="animate-spin" />
                    Streaming Response...
                  </div>
                  <div className="streaming-cursor">
                    <MarkdownRenderer content={streamingContent} />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Upload Notification */}
      {uploadState.status !== "idle" && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 bg-[#111116] border border-[#22222a] rounded-full py-2 px-4 flex items-center gap-2 shadow-lg animate-bounce text-xs">
          {uploadState.status === "uploading" && <Loader2 size={13} className="animate-spin text-cyan-400" />}
          {uploadState.status === "success" && <CheckCircle2 size={13} className="text-emerald-400" />}
          {uploadState.status === "error" && <AlertCircle size={13} className="text-red-400" />}
          <span className="text-gray-300 font-medium">{uploadState.msg}</span>
        </div>
      )}

      {/* Input Tray */}
      <div className="p-4 border-t border-[#1e1e24] bg-[#08080c]/80 backdrop-blur-md relative z-10">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto flex items-center gap-2 bg-[#101016] border border-[#22222a] rounded-xl p-2 focus-within:border-emerald-500/40 transition-all">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".txt,.md,.pdf"
            className="hidden"
          />
          <button
            type="button"
            onClick={triggerUpload}
            disabled={isStreaming}
            className="p-2 rounded-lg hover:bg-[#1a1a24] text-gray-400 hover:text-gray-200 transition-colors disabled:opacity-50"
            title="Upload file (.txt, .md, .pdf)"
          >
            <Paperclip size={18} />
          </button>
          
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={sessionExpired ? "Session expired. Start a new one." : "Ask CogniFlow to solve a problem..."}
            disabled={isStreaming || sessionExpired}
            className="flex-1 bg-transparent border-0 outline-none text-sm text-gray-200 placeholder-gray-500 px-2 disabled:opacity-50"
          />
          
          <button
            type="submit"
            disabled={!input.trim() || isStreaming || sessionExpired}
            className="p-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:bg-[#1b1c26] text-black disabled:text-gray-600 transition-all font-semibold shrink-0"
          >
            {isStreaming ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </form>
        <div className="text-center mt-2">
          <p className="text-[10px] text-gray-600 font-mono">
            Supported inputs: Text prompts & file attachments (.txt, .md, .pdf up to 10MB)
          </p>
        </div>
      </div>
    </div>
  );
}
