"use strict";
"use client";

import React, { useState, useEffect } from "react";
import Sidebar from "@/components/Sidebar";
import ChatArea from "@/components/ChatArea";
import Timeline, { TimelineStep } from "@/components/Timeline";
import MemoryInspector from "@/components/MemoryInspector";
import Dashboard from "@/components/Dashboard";
import { Brain, Database, BarChart3, RotateCcw, AlertTriangle } from "lucide-react";
import confetti from "canvas-confetti";

interface Session {
  session_id: string;
  created_at: number;
  last_active: number;
  summary: string;
  tool_calls_count: number;
  avg_response_time: number;
  ttl_display: string;
  most_used_tool: string;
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

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function Home() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [metadata, setMetadata] = useState<Session | null>(null);
  
  // SSE Streaming state
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [streamingContent, setStreamingContent] = useState<string>("");
  const [timelineSteps, setTimelineSteps] = useState<TimelineStep[]>([]);
  
  // Right drawer selection tab
  const [activeTab, setActiveTab] = useState<"timeline" | "memory" | "analytics">("timeline");
  
  // Health diagnostics states
  const [redisStatus, setRedisStatus] = useState<string>("checking");
  const [openaiStatus, setOpenaiStatus] = useState<string>("checking");
  const [isError, setIsError] = useState<string>("");

  // 1. Initial Load and Diagnostics
  useEffect(() => {
    fetchSessions();
    checkHealth();
    
    // Set a periodic health check every 30 seconds
    const interval = setInterval(() => {
      checkHealth();
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // 2. Fetch Session Details when session changes
  useEffect(() => {
    if (currentSessionId) {
      fetchSessionDetails(currentSessionId);
    } else {
      setMessages([]);
      setMetadata(null);
      setTimelineSteps([]);
    }
  }, [currentSessionId]);

  const checkHealth = async () => {
    try {
      const res = await fetch(`${API_URL}/api/health`);
      if (res.ok) {
        const data = await res.json();
        setRedisStatus(data.redis);
        setOpenaiStatus(data.openai);
      } else {
        setRedisStatus("disconnected");
        setOpenaiStatus("degraded");
      }
    } catch (e) {
      setRedisStatus("disconnected");
      setOpenaiStatus("disconnected");
    }
  };

  const fetchSessions = async () => {
    try {
      const res = await fetch(`${API_URL}/api/sessions`);
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
        // If current session is not selected but we have sessions, select the first one
        if (data.length > 0 && !currentSessionId) {
          setCurrentSessionId(data[0].session_id);
        }
      }
    } catch (e) {
      console.error("Failed to fetch sessions:", e);
    }
  };

  const fetchSessionDetails = async (id: string) => {
    try {
      const res = await fetch(`${API_URL}/api/session/${id}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
        setMetadata(data.metadata || null);
        
        // Reconstruct timeline steps from existing history
        reconstructTimeline(data.messages || []);
      }
    } catch (e) {
      console.error("Failed to fetch session details:", e);
    }
  };

  const reconstructTimeline = (msgs: Message[]) => {
    const steps: TimelineStep[] = [];
    let idx = 0;
    
    msgs.forEach((m) => {
      if (m.role === "user") {
        steps.push({
          id: `start-${idx++}`,
          type: "start",
          title: "User Query Received",
          content: m.content,
          timestamp: Date.now(),
        });
      } else if (m.role === "assistant") {
        // If it contains tool calls, it was a thought
        if (m.tool_calls && m.tool_calls.length > 0) {
          steps.push({
            id: `thought-${idx++}`,
            type: "thought",
            title: "Agent Reasoning / Thought",
            content: m.content || "Thinking of calling tools...",
            timestamp: Date.now(),
          });
          
          m.tool_calls.forEach((tc) => {
            steps.push({
              id: tc.id,
              type: "action",
              title: "Tool Selected",
              toolName: tc.name,
              toolInput: tc.args,
              timestamp: Date.now(),
            });
          });
        } else {
          // Final Answer
          steps.push({
            id: `answer-${idx++}`,
            type: "answer",
            title: "Final Answer Formulated",
            content: m.content,
            timestamp: Date.now(),
          });
        }
      } else if (m.role === "tool") {
        steps.push({
          id: `${m.tool_call_id}-obs`,
          type: "observation",
          title: "Tool Output Observed",
          toolName: m.name,
          toolOutput: m.content,
          duration: 0.1, // mock duration for history
          success: !m.content.startsWith("Error:"),
          timestamp: Date.now(),
        });
      }
    });
    setTimelineSteps(steps);
  };

  const handleNewChat = () => {
    // Generate new UUID local-side or let backend handle it on chat call
    const newId = crypto.randomUUID();
    setCurrentSessionId(newId);
    setMessages([]);
    setMetadata(null);
    setTimelineSteps([]);
    
    // Proactively initialize in sessions list
    const newSession: Session = {
      session_id: newId,
      created_at: Date.now() / 1000,
      last_active: Date.now() / 1000,
      summary: "New Conversation Session",
      tool_calls_count: 0,
      avg_response_time: 0.0,
      ttl_display: "24h 0m",
      most_used_tool: "None",
      tool_stats: {},
    };
    
    setSessions((prev) => [newSession, ...prev]);
  };

  const handleDeleteSession = async (id: string) => {
    try {
      const res = await fetch(`${API_URL}/api/session/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.session_id !== id));
        if (currentSessionId === id) {
          setCurrentSessionId("");
        }
      }
    } catch (e) {
      console.error("Failed to delete session:", e);
    }
  };

  const handleUploadFile = async (file: File): Promise<boolean> => {
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${API_URL}/api/upload`, {
        method: "POST",
        body: formData,
      });
      return res.ok;
    } catch (e) {
      console.error("Failed to upload file:", e);
      return false;
    }
  };

  const handleSendMessage = async (text: string) => {
    if (isStreaming) return;
    setIsError("");
    setIsStreaming(true);
    setStreamingContent("");
    
    // Ensure we have a current session id
    const sessionId = currentSessionId || crypto.randomUUID();
    if (!currentSessionId) {
      setCurrentSessionId(sessionId);
    }

    // 1. Instantly append User Message to Local state
    const userMsg: Message = { role: "user", content: text, type: "human" };
    setMessages((prev) => [...prev, userMsg]);
    
    // 2. Clear and set initial timeline steps
    const initialSteps: TimelineStep[] = [
      {
        id: "start",
        type: "start",
        title: "User Query Received",
        content: text,
        timestamp: Date.now(),
      },
      {
        id: "status-init",
        type: "status",
        title: "Agent Loop Status",
        content: "Initializing ReAct agent process...",
        timestamp: Date.now(),
      }
    ];
    setTimelineSteps(initialSteps);
    setActiveTab("timeline");

    try {
      const res = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: text,
          session_id: sessionId,
        }),
      });

      if (!res.ok) {
        throw new Error(`Chat API error: ${res.statusText}`);
      }

      if (!res.body) {
        throw new Error("No response body received from stream.");
      }

      // 3. SSE Stream Reader
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      
      let currentThoughtId = "";
      let lastThoughtContent = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        
        // Split SSE blocks by double newline
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() || ""; // keep unfinished block piece

        for (const block of blocks) {
          if (!block.trim()) continue;

          // Parse event name and data line-by-line
          const lines = block.split("\n");
          let eventType = "";
          let dataStr = "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              eventType = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              dataStr = line.slice(6).trim();
            }
          }

          if (!eventType || !dataStr) continue;
          
          try {
            const data = JSON.parse(dataStr);
            
            switch (eventType) {
              case "status":
                // Update final status step
                setTimelineSteps((prev) => {
                  const filtered = prev.filter((s) => s.id !== "status-active");
                  return [
                    ...filtered,
                    {
                      id: "status-active",
                      type: "status",
                      title: "Agent Loop Status",
                      content: data.message,
                      timestamp: Date.now(),
                    },
                  ];
                });
                break;

              case "thought":
                // Model is streaming its thought reasoning
                if (!currentThoughtId) {
                  currentThoughtId = `thought-${Date.now()}`;
                  lastThoughtContent = "";
                }
                lastThoughtContent += data.token;
                
                // Update the current thought node in the timeline
                setTimelineSteps((prev) => {
                  const withoutCurrent = prev.filter((s) => s.id !== currentThoughtId);
                  return [
                    ...withoutCurrent,
                    {
                      id: currentThoughtId,
                      type: "thought",
                      title: "Agent Reasoning / Thought",
                      content: lastThoughtContent,
                      timestamp: Date.now(),
                    },
                  ];
                });
                break;

              case "thought_complete":
                // Thought token collection finished. Close the thought block.
                currentThoughtId = "";
                lastThoughtContent = "";
                break;

              case "action":
                // Model triggered a tool call
                setTimelineSteps((prev) => [
                  ...prev,
                  {
                    id: data.tool_call_id,
                    type: "action",
                    title: "Tool Selected",
                    toolName: data.tool,
                    toolInput: data.input,
                    timestamp: Date.now(),
                  },
                ]);
                break;

              case "observation":
                // Tool executed successfully, returned result
                setTimelineSteps((prev) => [
                  ...prev,
                  {
                    id: `${data.tool_call_id}-obs`,
                    type: "observation",
                    title: "Tool Output Observed",
                    toolName: data.tool,
                    toolOutput: data.output,
                    duration: data.duration,
                    success: data.success,
                    timestamp: Date.now(),
                  },
                ]);
                break;

              case "answer":
                // Model is streaming the final response text
                setStreamingContent((prev) => prev + data.token);
                break;

              case "transition_to_answer":
                // If no tools were called in the first turn, we streamed text as thought.
                // We transition it to the final answer box.
                setStreamingContent(data.text);
                break;

              case "metrics":
                // Execution finished. Append final answer step in the timeline
                setTimelineSteps((prev) => {
                  const clean = prev.filter((s) => s.id !== "status-active");
                  return [
                    ...clean,
                    {
                      id: "answer-final",
                      type: "answer",
                      title: "Final Answer Formulated",
                      content: `Execution completed in ${data.total_duration}s. Time-To-First-Token: ${data.ttft || 0}s. Tokens: ${data.total_tokens || 0}`,
                      timestamp: Date.now(),
                    },
                  ];
                });

                // Trigger visual completion feedback!
                confetti({
                  particleCount: 100,
                  spread: 70,
                  origin: { y: 0.6 },
                  colors: ["#10b981", "#06b6d4", "#6366f1"],
                });
                break;

              case "error":
                setIsError(data.message);
                setTimelineSteps((prev) => [
                  ...prev,
                  {
                    id: `error-${Date.now()}`,
                    type: "observation",
                    title: "Execution Error",
                    toolOutput: data.message,
                    success: false,
                    timestamp: Date.now(),
                  },
                ]);
                break;
            }
          } catch (err) {
            console.error("Error parsing SSE JSON payload:", err);
          }
        }
      }

      // Finish streaming, reload sessions list & select details to fetch updated stats
      setIsStreaming(false);
      await fetchSessions();
      await fetchSessionDetails(sessionId);
      
    } catch (err: any) {
      console.error("SSE stream failed:", err);
      setIsError(err.message || "Network request failed.");
      setIsStreaming(false);
    }
  };

  const handleRefreshMemory = () => {
    if (currentSessionId) {
      fetchSessionDetails(currentSessionId);
      checkHealth();
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#08080c] text-gray-200">
      
      {/* 1. Left Sidebar */}
      <Sidebar
        sessions={sessions}
        currentSessionId={currentSessionId}
        onSelectSession={setCurrentSessionId}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        redisStatus={redisStatus}
        openaiStatus={openaiStatus}
      />

      {/* 2. Main Chat Playground */}
      <div className="flex-1 flex flex-col h-full overflow-hidden border-r border-[#1e1e24]">
        
        {/* Error notification header */}
        {isError && (
          <div className="bg-red-950/20 border-b border-red-500/20 py-2.5 px-6 flex items-center gap-2 text-xs text-red-400">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{isError}</span>
            <button
              onClick={() => setIsError("")}
              className="ml-auto text-[10px] uppercase font-bold hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        <ChatArea
          messages={messages}
          streamingContent={streamingContent}
          isStreaming={isStreaming}
          onSendMessage={handleSendMessage}
          onUploadFile={handleUploadFile}
          sessionExpired={metadata?.ttl_display === "Expired"}
        />
      </div>

      {/* 3. Right Activity Drawer Panel */}
      <div className="w-[440px] bg-[#0c0c12] flex flex-col h-full overflow-hidden">
        
        {/* Tab Selection Row */}
        <div className="flex border-b border-[#1e1e24] bg-[#09090d]">
          <button
            onClick={() => setActiveTab("timeline")}
            className={`flex-1 py-3.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-all ${
              activeTab === "timeline"
                ? "border-emerald-500 text-white bg-[#101016]"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            <Brain size={13} />
            Timeline
          </button>
          
          <button
            onClick={() => setActiveTab("memory")}
            className={`flex-1 py-3.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-all ${
              activeTab === "memory"
                ? "border-emerald-500 text-white bg-[#101016]"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            <Database size={13} />
            Memory
          </button>
          
          <button
            onClick={() => setActiveTab("analytics")}
            className={`flex-1 py-3.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-all ${
              activeTab === "analytics"
                ? "border-emerald-500 text-white bg-[#101016]"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            <BarChart3 size={13} />
            Analytics
          </button>
        </div>

        {/* Dynamic Panel Display */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {activeTab === "timeline" && (
            <Timeline steps={timelineSteps} isStreaming={isStreaming} />
          )}
          {activeTab === "memory" && (
            <MemoryInspector
              sessionId={currentSessionId}
              metadata={metadata}
              rawMessages={messages}
              onRefresh={handleRefreshMemory}
            />
          )}
          {activeTab === "analytics" && (
            <Dashboard metadata={metadata} />
          )}
        </div>
      </div>
    </div>
  );
}
