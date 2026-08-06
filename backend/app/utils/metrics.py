import time
from typing import Dict, Any, List

class ExecutionMetrics:
    def __init__(self):
        self.start_time: float = time.time()
        self.first_token_time: float = 0.0
        self.end_time: float = 0.0
        self.tool_calls: List[Dict[str, Any]] = []
        self.prompt_tokens: int = 0
        self.completion_tokens: int = 0

    def record_first_token(self):
        if self.first_token_time == 0.0:
            self.first_token_time = time.time()

    def record_tool_call(self, tool_name: str, duration: float, success: bool = True):
        self.tool_calls.append({
            "tool_name": tool_name,
            "duration": duration,
            "success": success,
            "timestamp": time.time()
        })

    def record_tokens(self, prompt: int, completion: int):
        self.prompt_tokens += prompt
        self.completion_tokens += completion

    def complete(self):
        self.end_time = time.time()

    @property
    def total_duration(self) -> float:
        return (self.end_time or time.time()) - self.start_time

    @property
    def ttft(self) -> float:
        if self.first_token_time == 0.0:
            return 0.0
        return self.first_token_time - self.start_time

    def to_dict(self) -> Dict[str, Any]:
        return {
            "total_duration": round(self.total_duration, 3),
            "ttft": round(self.ttft, 3) if self.ttft > 0 else None,
            "prompt_tokens": self.prompt_tokens,
            "completion_tokens": self.completion_tokens,
            "total_tokens": self.prompt_tokens + self.completion_tokens,
            "tool_calls": self.tool_calls
        }
