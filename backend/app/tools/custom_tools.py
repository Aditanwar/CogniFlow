import os
import time
import math
import numexpr
from typing import Optional
from langchain.tools import tool
from pypdf import PdfReader
from app.config.settings import settings
from app.utils.logger import logger
import httpx

# Helper function for retrying external calls
def execute_with_retry(func, retries=2, delay=1.0, *args, **kwargs):
    for attempt in range(retries + 1):
        try:
            return func(*args, **kwargs)
        except Exception as e:
            if attempt == retries:
                logger.error(f"Execution failed after {retries} retries: {str(e)}")
                raise e
            logger.warning(f"Attempt {attempt + 1} failed. Retrying in {delay}s... Error: {str(e)}")
            time.sleep(delay)
            delay *= 2

@tool("search_web")
def search_web(query: str) -> str:
    """Search the web for current events, facts, or general knowledge. 
    Input should be a search query string.
    """
    logger.info(f"Invoking search_web tool with query: {query}")
    
    # 1. Tavily Search
    if settings.TAVILY_API_KEY:
        def _call_tavily():
            url = "https://api.tavily.com/search"
            headers = {"Content-Type": "application/json"}
            payload = {
                "api_key": settings.TAVILY_API_KEY,
                "query": query,
                "search_depth": "basic",
                "max_results": 5
            }
            response = httpx.post(url, json=payload, headers=headers, timeout=10.0)
            response.raise_for_status()
            data = response.json()
            results = data.get("results", [])
            if not results:
                return "No search results found on Tavily."
            
            formatted = []
            for r in results:
                formatted.append(f"Title: {r.get('title')}\nURL: {r.get('url')}\nContent: {r.get('content')}\n")
            return "\n---\n".join(formatted)

        try:
            return execute_with_retry(_call_tavily)
        except Exception as e:
            logger.error(f"Tavily search failed: {str(e)}")
            # Fall back to SerpAPI if configured
            if not settings.SERPAPI_API_KEY:
                return f"Error executing web search via Tavily: {str(e)}"

    # 2. SerpAPI Search
    if settings.SERPAPI_API_KEY:
        def _call_serpapi():
            url = "https://serpapi.com/search"
            params = {
                "q": query,
                "api_key": settings.SERPAPI_API_KEY,
                "engine": "google",
                "num": 5
            }
            response = httpx.get(url, params=params, timeout=10.0)
            response.raise_for_status()
            data = response.json()
            organic = data.get("organic_results", [])
            if not organic:
                return "No search results found on SerpAPI."
            
            formatted = []
            for r in organic[:5]:
                formatted.append(f"Title: {r.get('title')}\nURL: {r.get('link')}\nSnippet: {r.get('snippet')}\n")
            return "\n---\n".join(formatted)

        try:
            return execute_with_retry(_call_serpapi)
        except Exception as e:
            return f"Error executing web search via SerpAPI: {str(e)}"

    # 3. Fallback Mock Search (If no API keys are provided)
    logger.warning("No search API key provided. Returning placeholder search results.")
    return (
        f"MOCK SEARCH RESULT for '{query}':\n"
        "To enable real web search, please configure TAVILY_API_KEY or SERPAPI_API_KEY in your .env file.\n"
        "Here is a mock response: The search query contains keywords related to your query. "
        "For testing purposes, mock search indicates that this request succeeded without hitting external APIs."
    )

@tool("calculator")
def calculator(expression: str) -> str:
    """Evaluate a mathematical expression.
    Supports basic operations (+, -, *, /), parentheses, and functions like sqrt, log, sin, cos, tan, exp.
    Example inputs: '12*45', 'sqrt(25)+10', '(234*44)/3'
    """
    logger.info(f"Invoking calculator tool with expression: {expression}")
    try:
        # Clean expression slightly
        cleaned = expression.strip().replace(" ", "")
        
        # Prevent arbitrary imports or function executions
        # numexpr is generally very safe and restricts namespaces
        allowed_dict = {
            "sqrt": math.sqrt,
            "log": math.log,
            "sin": math.sin,
            "cos": math.cos,
            "tan": math.tan,
            "exp": math.exp,
            "pi": math.pi,
            "e": math.e
        }
        
        result = numexpr.evaluate(cleaned, local_dict=allowed_dict)
        return str(result)
    except Exception as e:
        logger.error(f"Calculator failed to evaluate expression '{expression}': {str(e)}")
        return f"Error: Failed to evaluate expression '{expression}'. Detail: {str(e)}"

@tool("read_file")
def read_file(file_name: str) -> str:
    """Read the contents of an uploaded file. 
    Input must be the name of a file uploaded by the user (e.g. 'notes.txt', 'report.pdf').
    Supported extensions: .txt, .md, .pdf
    """
    logger.info(f"Invoking read_file tool with file_name: {file_name}")
    
    # Tool execution safeguard: enforce uploads directory sandbox
    safe_name = os.path.basename(file_name)
    file_path = os.path.join(settings.UPLOAD_DIR, safe_name)
    
    if not os.path.exists(file_path):
        # Scan if there's any file in settings.UPLOAD_DIR that matches or contains the name
        if os.path.exists(settings.UPLOAD_DIR):
            files = os.listdir(settings.UPLOAD_DIR)
            logger.warning(f"File {file_path} not found. Available files: {files}")
            return f"Error: File '{safe_name}' not found. Available uploads: {files}"
        return f"Error: File '{safe_name}' not found. No files uploaded yet."

    ext = os.path.splitext(safe_name)[1].lower()
    
    try:
        if ext in [".txt", ".md"]:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read(10000)  # Context safety limit
                if len(content) >= 10000:
                    content += "\n... [Truncated for context limit] ..."
                return content
                
        elif ext == ".pdf":
            reader = PdfReader(file_path)
            content_list = []
            char_count = 0
            for idx, page in enumerate(reader.pages):
                text = page.extract_text() or ""
                char_count += len(text)
                if char_count > 10000:
                    content_list.append(text[:10000 - (char_count - len(text))])
                    content_list.append("\n... [Truncated for context limit] ...")
                    break
                content_list.append(text)
            
            result_text = "\n".join(content_list)
            if not result_text.strip():
                return f"The PDF file '{safe_name}' appears to be empty or contains scanned images (OCR not supported)."
            return result_text
            
        else:
            return f"Error: Unsupported file format '{ext}'. Only .txt, .md, and .pdf are supported."
            
    except Exception as e:
        logger.error(f"Error reading file {safe_name}: {str(e)}")
        return f"Error: Could not read file '{safe_name}'. Detail: {str(e)}"

@tool("get_time")
def get_time(dummy: Optional[str] = None) -> str:
    """Get the current UTC date and time. 
    Use this when the query relates to the current date, time, year, or weekday.
    """
    logger.info("Invoking get_time tool")
    current_utc = time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime())
    return f"Current UTC Time: {current_utc}"
