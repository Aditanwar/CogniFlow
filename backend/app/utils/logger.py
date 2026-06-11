import logging
import sys
from contextvars import ContextVar
from typing import Optional

# Context variables for request and execution tracing
request_id_var: ContextVar[Optional[str]] = ContextVar("request_id", default=None)
execution_id_var: ContextVar[Optional[str]] = ContextVar("execution_id", default=None)

class StructuredFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        req_id = request_id_var.get()
        exec_id = execution_id_var.get()
        
        # Inject trace metadata into log formatting
        trace_str = ""
        if req_id:
            trace_str += f" [Req: {req_id}]"
        if exec_id:
            trace_str += f" [Exec: {exec_id}]"
            
        record.msg = f"{trace_str} {record.msg}"
        return super().format(record)

def setup_logger(name: str = "cogniflow") -> logging.Logger:
    logger = logging.getLogger(name)
    logger.setLevel(logging.INFO)
    
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = StructuredFormatter(
            "%(asctime)s [%(levelname)s] %(name)s: %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S"
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
        
    return logger

logger = setup_logger()
