import React from "react";
import { Brain, Wrench, Terminal, CheckCircle2, Loader2, Play } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export interface TimelineStep {
  id: string;
  type: "start" | "thought" | "action" | "observation" | "answer" | "status";
  title: string;
  content?: string;
  toolName?: string;
  toolInput?: any;
  toolOutput?: string;
  duration?: number;
  success?: boolean;
  timestamp: number;
}

interface TimelineProps {
  steps: TimelineStep[];
  isStreaming: boolean;
}

export default function Timeline({ steps, isStreaming }: TimelineProps) {
  return (
    <div className="flex-1 flex flex-col h-full bg-[#0c0c12] p-4 overflow-y-auto">
      <div className="flex items-center gap-2 border-b border-[#1e1e24] pb-3 mb-4">
        <Brain className="text-indigo-400" size={16} />
        <h2 className="text-sm font-semibold text-white uppercase tracking-wider">
          Reasoning Timeline
        </h2>
      </div>

      {steps.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
          <Play size={24} className="text-gray-600 mb-2 animate-pulse" />
          <p className="text-xs text-gray-500">
            No active execution. Send a message to inspect the agent's thought process.
          </p>
        </div>
      ) : (
        <div className="relative border-l border-[#22222f] ml-3.5 pl-6 space-y-6">
          <AnimatePresence initial={false}>
            {steps.map((step, index) => {
              const { icon, colorClass, title } = getStepMetaData(step);
              
              return (
                <motion.div
                  key={step.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.3 }}
                  className="relative group"
                >
                  {/* Glowing Node Dot on the Timeline Line */}
                  <span className={`absolute -left-[31px] top-1.5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-[#0c0c12] ${colorClass}`}>
                    {icon}
                  </span>

                  {/* Step Card */}
                  <div className="rounded-xl border border-[#1e1e24] bg-[#101016] p-4 transition-colors hover:border-[#2a2a38]">
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-xs font-semibold text-white">
                        {title}
                      </span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        {new Date(step.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>

                    {/* Inner content according to event type */}
                    {step.type === "thought" && step.content && (
                      <p className="text-xs italic text-gray-300 whitespace-pre-line leading-relaxed">
                        {step.content}
                      </p>
                    )}

                    {step.type === "action" && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs text-amber-400 font-mono font-semibold">
                          <span>tool:</span>
                          <span className="bg-[#2a2315] px-1 py-0.5 rounded border border-amber-500/20">
                            {step.toolName}
                          </span>
                        </div>
                        {step.toolInput && (
                          <pre className="text-[10px] text-gray-400 font-mono bg-[#09090e] p-2 rounded border border-[#1a1a24] overflow-x-auto whitespace-pre-wrap">
                            {typeof step.toolInput === "object"
                              ? JSON.stringify(step.toolInput, null, 2)
                              : step.toolInput}
                          </pre>
                        )}
                      </div>
                    )}

                    {step.type === "observation" && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-gray-500">
                          <span className="flex items-center gap-1">
                            <Terminal size={11} />
                            Observation
                          </span>
                          {step.duration !== undefined && (
                            <span className="font-mono bg-[#162220] text-emerald-400 px-1 py-0.5 rounded border border-emerald-500/10">
                              {step.duration}s
                            </span>
                          )}
                        </div>
                        <pre className="text-[10px] font-mono p-2 bg-[#08080c] text-emerald-400 rounded border border-emerald-900/10 max-h-40 overflow-y-auto whitespace-pre-wrap">
                          {step.toolOutput}
                        </pre>
                      </div>
                    )}

                    {step.type === "status" && (
                      <div className="flex items-center gap-2 text-xs text-cyan-400">
                        {isStreaming && index === steps.length - 1 ? (
                          <Loader2 size={13} className="animate-spin text-cyan-400" />
                        ) : (
                          <Play size={11} />
                        )}
                        <span className="italic">{step.content}</span>
                      </div>
                    )}

                    {step.type === "answer" && step.content && (
                      <p className="text-xs text-emerald-400 leading-relaxed font-medium">
                        {step.content.slice(0, 150)}
                        {step.content.length > 150 ? "..." : ""}
                      </p>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function getStepMetaData(step: TimelineStep) {
  switch (step.type) {
    case "start":
      return {
        icon: <Play size={8} className="text-indigo-400" />,
        colorClass: "bg-indigo-950/40 text-indigo-400 border border-indigo-500/30",
        title: "User Query Received"
      };
    case "thought":
      return {
        icon: <Brain size={8} className="text-indigo-400" />,
        colorClass: "bg-indigo-950/40 text-indigo-400 border border-indigo-500/30",
        title: "Agent Reasoning / Thought"
      };
    case "action":
      return {
        icon: <Wrench size={8} className="text-amber-400" />,
        colorClass: "bg-amber-950/40 text-amber-400 border border-amber-500/30",
        title: "Tool Selected"
      };
    case "observation":
      return {
        icon: <Terminal size={8} className="text-cyan-400" />,
        colorClass: "bg-cyan-950/40 text-cyan-400 border border-cyan-500/30",
        title: "Tool Output Observed"
      };
    case "status":
      return {
        icon: <Loader2 size={8} className="text-cyan-400 animate-spin" />,
        colorClass: "bg-cyan-950/40 text-cyan-400 border border-cyan-500/30",
        title: "Agent Loop Status"
      };
    case "answer":
      return {
        icon: <CheckCircle2 size={8} className="text-emerald-400" />,
        colorClass: "bg-emerald-950/40 text-emerald-400 border border-emerald-500/30",
        title: "Final Answer Formulated"
      };
    default:
      return {
        icon: <Play size={8} className="text-gray-400" />,
        colorClass: "bg-gray-900 border border-gray-700",
        title: "Execution Step"
      };
  }
}
