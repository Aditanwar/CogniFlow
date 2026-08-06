from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field

class ChatRequest(BaseModel):
    query: str = Field(..., description="The user question to process")
    session_id: Optional[str] = Field(None, description="The session ID. If not provided, a new one will be created.")

class SessionResponse(BaseModel):
    session_id: str
    created_at: float
    last_active: float
    summary: str
    tool_calls_count: int
    avg_response_time: float
    ttl_display: str
    most_used_tool: str
    tool_stats: Optional[Dict[str, int]] = None

class HealthResponse(BaseModel):
    status: str
    redis: str
    openai: str
    upload_dir_exists: bool
