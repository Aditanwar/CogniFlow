import React from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { BarChart3, TrendingUp, Zap, ZapOff, Play } from "lucide-react";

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

interface DashboardProps {
  metadata: SessionMetadata | null;
}

const DEFAULT_TOOLS = ["search_web", "calculator", "read_file", "get_time"];

export default function Dashboard({ metadata }: DashboardProps) {
  if (!metadata) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-[#0c0c12]">
        <BarChart3 size={24} className="text-gray-600 mb-2" />
        <p className="text-xs text-gray-500">
          No session selected. Start a chat session to populate analytics dashboards.
        </p>
      </div>
    );
  }

  // Parse tool stats or build from defaults
  const toolStats = metadata.tool_stats || {};
  const chartData = DEFAULT_TOOLS.map((tool) => ({
    name: tool,
    calls: toolStats[tool] || 0,
  }));

  const totalCalls = metadata.tool_calls_count || 0;
  const mostUsed = metadata.most_used_tool || "None";
  const avgResponse = metadata.avg_response_time || 0.0;
  const runsCount = metadata.execution_count || 0;

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0c0c12] p-4 overflow-y-auto">
      {/* Title */}
      <div className="flex items-center gap-2 border-b border-[#1e1e24] pb-3 mb-4">
        <BarChart3 className="text-cyan-400" size={16} />
        <h2 className="text-sm font-semibold text-white uppercase tracking-wider">
          Tool Analytics Dashboard
        </h2>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        <div className="bg-[#101016] border border-[#1e1e24] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[9px] text-gray-500 font-bold uppercase tracking-wider mb-1">
            <Zap size={11} className="text-emerald-400" />
            Total Tool Calls
          </div>
          <div className="text-2xl font-bold text-white font-mono leading-none">
            {totalCalls}
          </div>
          <div className="text-[9px] text-gray-600 font-mono mt-1">
            Across {runsCount} iterations
          </div>
        </div>

        <div className="bg-[#101016] border border-[#1e1e24] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[9px] text-gray-500 font-bold uppercase tracking-wider mb-1">
            <TrendingUp size={11} className="text-indigo-400" />
            Most Active Tool
          </div>
          <div className="text-sm font-bold text-white font-mono leading-none py-1 truncate">
            {mostUsed}
          </div>
          <div className="text-[9px] text-gray-600 font-mono mt-1">
            Highest frequency tool
          </div>
        </div>

        <div className="bg-[#101016] border border-[#1e1e24] rounded-xl p-3.5 flex flex-col justify-between col-span-2">
          <div className="flex items-center gap-1.5 text-[9px] text-gray-500 font-bold uppercase tracking-wider mb-1">
            <ZapOff size={11} className="text-cyan-400" />
            Average Response Latency
          </div>
          <div className="flex items-baseline gap-1.5">
            <div className="text-2xl font-bold text-white font-mono leading-none">
              {avgResponse.toFixed(2)}
            </div>
            <div className="text-xs text-gray-400 font-mono">seconds</div>
          </div>
          <div className="text-[9px] text-gray-600 font-mono mt-1">
            Running average response latency
          </div>
        </div>
      </div>

      {/* Tool Distribution Chart */}
      <div className="bg-[#101016] border border-[#1e1e24] rounded-xl p-4 flex flex-col">
        <div className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-4 font-mono">
          Tool Invocations Distribution
        </div>

        {totalCalls === 0 ? (
          <div className="h-[200px] flex items-center justify-center text-xs text-gray-500 italic border border-dashed border-[#22222a] rounded-lg">
            No tools invoked in this session yet.
          </div>
        ) : (
          <div className="w-full h-[220px] pr-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 5, right: 0, left: -25, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1c1c24" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#6b7280"
                  fontSize={9}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#6b7280"
                  fontSize={9}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101016",
                    borderColor: "#1e1e24",
                    fontSize: 11,
                    color: "#ffffff",
                    borderRadius: 8,
                  }}
                  cursor={{ fill: "rgba(255, 255, 255, 0.03)" }}
                />
                <Bar
                  dataKey="calls"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
