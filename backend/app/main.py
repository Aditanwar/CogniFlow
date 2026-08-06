import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config.settings import settings
from app.api.endpoints import router as api_router
from app.utils.logger import logger

# Initialize FastAPI App
app = FastAPI(
    title="CogniFlow AI Agent Platform",
    description="Production-grade autonomous AI Agent platform using ReAct and OpenAI Tool Calling",
    version="1.0.0"
)

# Set up CORS Middleware to support local/docker development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict this to ["http://localhost:3000"] in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Router
app.include_router(api_router, prefix="/api")

@app.on_event("startup")
async def startup_event():
    logger.info("Starting up CogniFlow AI Backend...")
    # Verify/create uploads directory
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    logger.info(f"Uploads directory verified at: {settings.UPLOAD_DIR}")

@app.on_event("shutdown")
async def shutdown_event():
    logger.info("Shutting down CogniFlow AI Backend...")
