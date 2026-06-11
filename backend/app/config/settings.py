import os
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    # API Keys
    OPENAI_API_KEY: str
    TAVILY_API_KEY: Optional[str] = None
    SERPAPI_API_KEY: Optional[str] = None

    # Redis Connection
    REDIS_URL: str = "redis://redis:6379/0"

    # Agent Constraints
    AGENT_MAX_ITERATIONS: int = 10
    AGENT_TIMEOUT_SECONDS: float = 30.0
    SESSION_TTL_SECONDS: int = 86400  # 24 hours

    # Uploads Config
    UPLOAD_DIR: str = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 
        "uploads"
    )

    # Allow loading from environment file
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings(_env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".env"))
