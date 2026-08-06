import json
import time
from typing import Dict, Any, List, Optional
import redis
from langchain_core.chat_history import BaseChatMessageHistory
from langchain_core.messages import BaseMessage, message_to_dict, messages_from_dict
from app.config.settings import settings
from app.utils.logger import logger

class RedisChatMessageHistory(BaseChatMessageHistory):
    """Custom implementation of BaseChatMessageHistory using Redis,
    ensuring proper JSON serialization and TTL enforcement.
    """
    def __init__(self, session_id: str, redis_client: redis.Redis, ttl: int = 86400):
        self.session_id = session_id
        self.client = redis_client
        self.key = f"chat:{session_id}"
        self.ttl = ttl

    @property
    def messages(self) -> List[BaseMessage]:
        try:
            items = self.client.lrange(self.key, 0, -1)
            if not items:
                return []
            dicts = [json.loads(item.decode("utf-8")) for item in items]
            return messages_from_dict(dicts)
        except Exception as e:
            logger.error(f"Error reading messages from Redis: {str(e)}")
            return []

    def add_message(self, message: BaseMessage) -> None:
        try:
            m_dict = message_to_dict(message)
            self.client.rpush(self.key, json.dumps(m_dict))
            self.client.expire(self.key, self.ttl)
        except Exception as e:
            logger.error(f"Error adding message to Redis: {str(e)}")

    def clear(self) -> None:
        try:
            self.client.delete(self.key)
        except Exception as e:
            logger.error(f"Error clearing message history: {str(e)}")


class InMemoryChatMessageHistory(BaseChatMessageHistory):
    """In-memory fallback for message history when Redis is offline."""
    def __init__(self, session_id: str):
        self.session_id = session_id
        self._messages: List[BaseMessage] = []

    @property
    def messages(self) -> List[BaseMessage]:
        return self._messages

    def add_message(self, message: BaseMessage) -> None:
        self._messages.append(message)

    def clear(self) -> None:
        self._messages = []


class RedisMemoryManager:
    def __init__(self):
        self.client: Optional[redis.Redis] = None
        self.use_fallback = False
        
        # In-memory storage mock
        self._in_memory_chats: Dict[str, InMemoryChatMessageHistory] = {}
        self._in_memory_metadata: Dict[str, Dict[str, Any]] = {}
        self._in_memory_ttl: Dict[str, float] = {} # Key: expiry time
        
        self.connect()

    def connect(self):
        try:
            self.client = redis.Redis.from_url(settings.REDIS_URL)
            self.client.ping()
            self.use_fallback = False
            logger.info("Successfully connected to Redis database.")
        except Exception as e:
            logger.warning(
                f"Failed to connect to Redis at {settings.REDIS_URL}. "
                "Falling back to Local In-Memory Mode. (State will not persist across server restarts)."
            )
            self.client = None
            self.use_fallback = True

    def get_redis_client(self) -> Optional[redis.Redis]:
        if not self.client and not self.use_fallback:
            self.connect()
        return self.client

    def get_chat_history(self, session_id: str) -> BaseChatMessageHistory:
        if self.use_fallback:
            if session_id not in self._in_memory_chats:
                self._in_memory_chats[session_id] = InMemoryChatMessageHistory(session_id)
            return self._in_memory_chats[session_id]
        
        try:
            client = self.get_redis_client()
            if client:
                return RedisChatMessageHistory(session_id, client, settings.SESSION_TTL_SECONDS)
        except Exception:
            logger.error("Redis connection lost during get_chat_history call, returning in-memory fallback.")
            
        if session_id not in self._in_memory_chats:
            self._in_memory_chats[session_id] = InMemoryChatMessageHistory(session_id)
        return self._in_memory_chats[session_id]

    def initialize_session(self, session_id: str):
        """Sets up the initial metadata for a new session."""
        now = time.time()
        initial_metadata = {
            "session_id": session_id,
            "created_at": now,
            "last_active": now,
            "summary": "",
            "tool_calls_count": 0,
            "total_tokens_used": 0,
            "avg_response_time": 0.0,
            "most_used_tool": "None"
        }
        
        if self.use_fallback:
            if session_id not in self._in_memory_metadata:
                self._in_memory_metadata[session_id] = initial_metadata
                self._in_memory_ttl[session_id] = now + settings.SESSION_TTL_SECONDS
                logger.info(f"[In-Memory] Initialized session metadata for ID: {session_id}")
            return

        try:
            client = self.get_redis_client()
            if client:
                meta_key = f"metadata:{session_id}"
                if not client.exists(meta_key):
                    client.setex(
                        meta_key,
                        settings.SESSION_TTL_SECONDS,
                        json.dumps(initial_metadata)
                    )
                    logger.info(f"Initialized session metadata for ID: {session_id}")
                return
        except Exception:
            logger.error("Redis error in initialize_session, using in-memory mock.")
            
        if session_id not in self._in_memory_metadata:
            self._in_memory_metadata[session_id] = initial_metadata
            self._in_memory_ttl[session_id] = now + settings.SESSION_TTL_SECONDS

    def get_session_metadata(self, session_id: str) -> Dict[str, Any]:
        """Gets metadata and appends the computed remaining TTL string."""
        if self.use_fallback:
            # Check local expiration
            expiry = self._in_memory_ttl.get(session_id, 0)
            now = time.time()
            if expiry < now and session_id in self._in_memory_ttl:
                # Expired
                self.delete_session(session_id)
                return {}
                
            metadata = self._in_memory_metadata.get(session_id, {})
            if not metadata:
                self.initialize_session(session_id)
                metadata = self._in_memory_metadata.get(session_id, {})
                
            ttl_seconds = int(max(0, expiry - now))
            hours = ttl_seconds // 3600
            minutes = (ttl_seconds % 3600) // 60
            
            metadata_copy = metadata.copy()
            metadata_copy["ttl_display"] = f"{hours}h {minutes}m"
            metadata_copy["ttl_seconds"] = ttl_seconds
            return metadata_copy

        try:
            client = self.get_redis_client()
            if client:
                meta_key = f"metadata:{session_id}"
                data = client.get(meta_key)
                if not data:
                    self.initialize_session(session_id)
                    data = client.get(meta_key)
                    if not data:
                        return {}
                
                metadata = json.loads(data.decode("utf-8"))
                ttl_seconds = client.ttl(meta_key)
                if ttl_seconds > 0:
                    hours = ttl_seconds // 3600
                    minutes = (ttl_seconds % 3600) // 60
                    metadata["ttl_display"] = f"{hours}h {minutes}m"
                    metadata["ttl_seconds"] = ttl_seconds
                else:
                    metadata["ttl_display"] = "Expired"
                    metadata["ttl_seconds"] = 0
                return metadata
        except Exception as e:
            logger.error(f"Redis get_session_metadata failed: {str(e)}. Using in-memory fallback.")
            self.use_fallback = True
            return self.get_session_metadata(session_id)

    def update_session_metadata(self, session_id: str, updates: Dict[str, Any]):
        """Safely updates session metadata values and preserves TTL."""
        if self.use_fallback:
            current = self._in_memory_metadata.get(session_id, {})
            if not current:
                self.initialize_session(session_id)
                current = self._in_memory_metadata.get(session_id, {})
                
            current.update(updates)
            current["last_active"] = time.time()
            self._in_memory_metadata[session_id] = current
            # Keep existing expiry time
            return

        try:
            client = self.get_redis_client()
            if client:
                meta_key = f"metadata:{session_id}"
                current = self.get_session_metadata(session_id)
                if not current:
                    return
                
                current.update(updates)
                current["last_active"] = time.time()
                
                ttl_remaining = client.ttl(meta_key)
                ttl = ttl_remaining if ttl_remaining > 0 else settings.SESSION_TTL_SECONDS
                
                to_save = current.copy()
                to_save.pop("ttl_display", None)
                to_save.pop("ttl_seconds", None)
                
                client.setex(meta_key, ttl, json.dumps(to_save))
                return
        except Exception as e:
            logger.error(f"Redis update_session_metadata failed: {str(e)}. Using in-memory fallback.")
            self.use_fallback = True
            self.update_session_metadata(session_id, updates)

    def list_sessions(self) -> List[Dict[str, Any]]:
        """Scans metadata keys and aggregates session details."""
        if self.use_fallback:
            sessions = []
            now = time.time()
            # Clean expired before listing
            expired_ids = [sid for sid, exp in self._in_memory_ttl.items() if exp < now]
            for sid in expired_ids:
                self.delete_session(sid)
                
            for session_id in list(self._in_memory_metadata.keys()):
                meta = self.get_session_metadata(session_id)
                if meta:
                    sessions.append(meta)
            sessions.sort(key=lambda s: s.get("last_active", 0), reverse=True)
            return sessions

        try:
            client = self.get_redis_client()
            sessions = []
            if client:
                for key in client.scan_iter("metadata:*"):
                    session_id = key.decode("utf-8").split(":")[1]
                    meta = self.get_session_metadata(session_id)
                    if meta:
                        sessions.append(meta)
                sessions.sort(key=lambda s: s.get("last_active", 0), reverse=True)
                return sessions
        except Exception as e:
            logger.error(f"Redis list_sessions failed: {str(e)}. Using in-memory fallback.")
            self.use_fallback = True
            return self.list_sessions()

    def delete_session(self, session_id: str):
        """Cleans all traces of session keys."""
        if self.use_fallback:
            self._in_memory_chats.pop(session_id, None)
            self._in_memory_metadata.pop(session_id, None)
            self._in_memory_ttl.pop(session_id, None)
            logger.info(f"[In-Memory] Deleted session data: {session_id}")
            return

        try:
            client = self.get_redis_client()
            if client:
                client.delete(f"chat:{session_id}")
                client.delete(f"metadata:{session_id}")
                logger.info(f"Deleted all Redis data for session: {session_id}")
                return
        except Exception as e:
            logger.error(f"Redis delete_session failed: {str(e)}")
            self.use_fallback = True
            self.delete_session(session_id)

redis_memory_manager = RedisMemoryManager()
