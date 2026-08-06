from typing import List, Dict, Any
from app.memory.redis_memory import redis_memory_manager

class ToolAnalyticsService:
    def record_execution_analytics(self, session_id: str, elapsed_time: float, tool_calls: List[Dict[str, Any]]):
        """Records execution statistics for a session.
        Updates counts, tool distributions, and average latency inside Redis metadata.
        """
        metadata = redis_memory_manager.get_session_metadata(session_id)
        if not metadata:
            return

        # 1. Update total counts and averages
        total_calls_current = metadata.get("tool_calls_count", 0)
        tool_calls_new = len(tool_calls)
        total_calls_updated = total_calls_current + tool_calls_new

        # Compute running average of response times
        current_avg = metadata.get("avg_response_time", 0.0)
        # We can store execution_count in metadata to calculate exact averages
        execution_count = metadata.get("execution_count", 0)
        new_execution_count = execution_count + 1
        
        updated_avg = ((current_avg * execution_count) + elapsed_time) / new_execution_count

        # 2. Update tool usage histogram
        tool_stats = metadata.get("tool_stats", {})
        for call in tool_calls:
            tool_name = call.get("tool_name")
            if tool_name:
                tool_stats[tool_name] = tool_stats.get(tool_name, 0) + 1

        # Determine most used tool
        most_used = "None"
        max_count = 0
        for t_name, count in tool_stats.items():
            if count > max_count:
                max_count = count
                most_used = t_name

        # 3. Save updates to Redis
        updates = {
            "tool_calls_count": total_calls_updated,
            "execution_count": new_execution_count,
            "avg_response_time": round(updated_avg, 3),
            "tool_stats": tool_stats,
            "most_used_tool": most_used
        }
        
        redis_memory_manager.update_session_metadata(session_id, updates)

tool_analytics_service = ToolAnalyticsService()
