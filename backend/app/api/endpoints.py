import os
import uuid
from typing import List, Dict, Any
from fastapi import APIRouter, UploadFile, File, HTTPException, BackgroundTasks
from fastapi.responses import StreamingResponse
from app.config.settings import settings
from app.schemas.chat import ChatRequest, SessionResponse, HealthResponse
from app.memory.redis_memory import redis_memory_manager
from app.agents.react_agent import AgentRunner
from app.utils.logger import logger, request_id_var, execution_id_var
from langchain_openai import ChatOpenAI
import httpx

router = APIRouter()

@router.post("/chat")
async def chat(request: ChatRequest):
    """Starts agent execution and streams reasoning and final response via SSE."""
    session_id = request.session_id or str(uuid.uuid4())
    request_id = str(uuid.uuid4())
    
    # Set context variables for logs tracing
    request_id_var.set(request_id)
    logger.info(f"Incoming chat request for session {session_id} - Query: {request.query}")

    # Ensure session metadata is initialized in Redis
    try:
        redis_memory_manager.initialize_session(session_id)
    except Exception as e:
        logger.error(f"Failed to initialize session in Redis: {str(e)}")
        raise HTTPException(status_code=500, detail="Database connection error. Redis is unavailable.")

    # Enforce tool upload directory exists
    if not os.path.exists(settings.UPLOAD_DIR):
        os.makedirs(settings.UPLOAD_DIR, exist_ok=True)

    agent_runner = AgentRunner(session_id=session_id, request_id=request_id)
    
    # Return Event Stream response with proper buffering disable headers
    return StreamingResponse(
        agent_runner.run(request.query),
        media_type="text/event-stream",
        headers={
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )

@router.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    """Uploads file to the agent sandbox folder. Supports .txt, .md, .pdf up to 10MB."""
    logger.info(f"Uploading file: {file.filename}")
    
    # 1. Validation - File Extension
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in [".txt", ".md", ".pdf"]:
        raise HTTPException(
            status_code=400, 
            detail=f"Unsupported file format '{ext}'. Only .txt, .md, and .pdf are allowed."
        )
        
    # 2. Validation - File Size (10MB Limit)
    max_size = 10 * 1024 * 1024 # 10MB
    contents = await file.read()
    if len(contents) > max_size:
        raise HTTPException(
            status_code=400,
            detail=f"File exceeds maximum allowed size of 10MB (Current: {round(len(contents)/(1024*1024), 2)}MB)"
        )
        
    # Reset read cursor and write file
    try:
        os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
        file_path = os.path.join(settings.UPLOAD_DIR, os.path.basename(file.filename))
        
        with open(file_path, "wb") as f:
            f.write(contents)
            
        logger.info(f"File uploaded successfully to {file_path}")
        return {
            "status": "success",
            "file_name": os.path.basename(file.filename),
            "size_bytes": len(contents)
        }
    except Exception as e:
        logger.error(f"Error saving uploaded file: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to save uploaded file: {str(e)}")

@router.get("/sessions", response_model=List[SessionResponse])
async def list_sessions():
    """Lists all active chat session metadata records and their TTL counts."""
    try:
        return redis_memory_manager.list_sessions()
    except Exception as e:
        logger.error(f"Failed to retrieve sessions: {str(e)}")
        raise HTTPException(status_code=500, detail="Database failure. Redis connection issue.")

@router.get("/session/{id}")
async def get_session(id: str):
    """Retrieves full conversation history message dicts and metadata for a specific session."""
    try:
        history = redis_memory_manager.get_chat_history(id)
        metadata = redis_memory_manager.get_session_metadata(id)
        
        if not metadata:
            raise HTTPException(status_code=404, detail="Session not found.")
            
        # Format messages into simple serialization dictionaries
        formatted_messages = []
        for msg in history.messages:
            role = "user"
            if msg.type == "human":
                role = "user"
            elif msg.type == "ai":
                role = "assistant"
            elif msg.type == "tool":
                role = "tool"
            else:
                role = msg.type
                
            msg_dict = {
                "role": role,
                "content": msg.content,
                "type": msg.type
            }
            # Include custom fields if any
            if hasattr(msg, "tool_calls") and msg.tool_calls:
                msg_dict["tool_calls"] = msg.tool_calls
            if hasattr(msg, "tool_call_id") and msg.tool_call_id:
                msg_dict["tool_call_id"] = msg.tool_call_id
            if hasattr(msg, "name") and msg.name:
                msg_dict["name"] = msg.name
                
            formatted_messages.append(msg_dict)
            
        return {
            "session_id": id,
            "metadata": metadata,
            "messages": formatted_messages
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to fetch session {id} history: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to load session details: {str(e)}")

@router.delete("/session/{id}")
async def delete_session(id: str):
    """Deletes all messages and metadata associated with a session ID."""
    try:
        redis_memory_manager.delete_session(id)
        return {"status": "success", "message": f"Session {id} successfully deleted."}
    except Exception as e:
        logger.error(f"Failed to delete session {id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to delete session: {str(e)}")

@router.get("/health", response_model=HealthResponse)
async def health_check():
    """Diagnostics endpoint that checks Redis and OpenAI API status."""
    redis_status = "healthy"
    openai_status = "healthy"
    
    # 1. Test Redis
    try:
        redis_memory_manager.get_redis_client().ping()
    except Exception as e:
        logger.error(f"Health check: Redis is down. Error: {str(e)}")
        redis_status = f"unhealthy: {str(e)}"
        
    # 2. Test OpenAI (simple fast verification of API key format or light check)
    if not settings.OPENAI_API_KEY:
        openai_status = "unhealthy: API key not set"
    else:
        # Quick non-blocking key verification (can check if it begins with sk-)
        if not settings.OPENAI_API_KEY.startswith("sk-"):
            openai_status = "unhealthy: invalid API key format"
            
    is_healthy = redis_status == "healthy" and not openai_status.startswith("unhealthy")
    
    return {
        "status": "healthy" if is_healthy else "degraded",
        "redis": redis_status,
        "openai": openai_status,
        "upload_dir_exists": os.path.exists(settings.UPLOAD_DIR)
    }
