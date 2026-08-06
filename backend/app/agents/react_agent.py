import asyncio
import json
import time
import uuid
from typing import AsyncGenerator, Dict, Any, List, Optional

from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, ToolMessage, BaseMessage
from langchain_core.utils.function_calling import convert_to_openai_tool

from app.config.settings import settings
from app.tools.custom_tools import search_web, calculator, read_file, get_time
from app.memory.redis_memory import redis_memory_manager
from app.services.summarizer import memory_summarizer
from app.services.analytics import tool_analytics_service
from app.utils.logger import logger
from app.utils.metrics import ExecutionMetrics

# Mapping of tool names to actual functions
TOOLS_MAP = {
    "search_web": search_web,
    "calculator": calculator,
    "read_file": read_file,
    "get_time": get_time
}

class AgentRunner:
    def __init__(self, session_id: str, request_id: str):
        self.session_id = session_id
        self.request_id = request_id
        self.execution_id = str(uuid.uuid4())
        self.metrics = ExecutionMetrics()
        
        # Initialize LangChain LLM with streaming enabled
        self.llm = ChatOpenAI(
            openai_api_key=settings.OPENAI_API_KEY,
            model="gpt-4o-mini",
            temperature=0.2,
            streaming=True
        )
        
        # Bind our tools to the LLM
        self.tools = list(TOOLS_MAP.values())
        self.llm_with_tools = self.llm.bind_tools(self.tools)

    async def run(self, user_query: str) -> AsyncGenerator[str, None]:
        """Main agent execution loop streaming events via Server-Sent Events (SSE)."""
        logger.info(f"Starting agent run for session {self.session_id}")
        start_time = time.time()
        
        # Yield initial status
        yield self._format_sse("status", {"message": "Initializing agent and fetching memory..."})
        
        try:
            # 1. Fetch Session Memory
            history_manager = redis_memory_manager.get_chat_history(self.session_id)
            session_metadata = redis_memory_manager.get_session_metadata(self.session_id)
            summary = session_metadata.get("summary", "")
            
            # 2. Build System Prompt (injecting summary if present)
            system_prompt = (
                "You are CogniFlow AI, an advanced, autonomous multi-step reasoning agent.\n"
                "You have access to a set of tools to answer user questions.\n"
                "Always follow the ReAct framework: think about the query, select a tool if needed, "
                "observe the results, and continue until you reach a final answer.\n\n"
            )
            if summary:
                system_prompt += f"Summary of previous conversation:\n{summary}\n\n"
                
            system_prompt += (
                "Current UTC timestamp: " + time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime()) + "\n"
                "If you read files, only use the file names provided. Do not invent files.\n"
                "Perform all steps step-by-step and explain your reasoning clearly."
            )
            
            # Combine history and the new query
            messages: List[BaseMessage] = [SystemMessage(content=system_prompt)]
            messages.extend(history_manager.messages)
            
            # Add user query (save it to history first)
            user_message = HumanMessage(content=user_query)
            messages.append(user_message)
            history_manager.add_message(user_message)
            
            yield self._format_sse("status", {"message": "Memory retrieved. Analyzing query..."})
            
            iteration = 0
            agent_finished = False
            last_message: Optional[AIMessage] = None
            
            while not agent_finished and iteration < settings.AGENT_MAX_ITERATIONS:
                iteration += 1
                yield self._format_sse("status", {"message": f"Reasoning (Iteration {iteration})..."})
                
                # Setup variables to accumulate LLM outputs
                text_content = ""
                tool_calls_raw = []
                is_first_token = True
                
                # Stream the LLM response
                async for chunk in self.llm_with_tools.astream(messages):
                    # Record TTFT on first token
                    if is_first_token:
                        self.metrics.record_first_token()
                        is_first_token = False
                    
                    # Accumulate text content
                    if chunk.content:
                        text_content += chunk.content
                        # Stream token in real-time
                        # If we have already executed tools, we can assume this is the final answer.
                        # Otherwise, stream as thought (we will transition it if no tools are called).
                        stream_type = "answer" if iteration > 1 else "thought"
                        yield self._format_sse(stream_type, {"token": chunk.content})
                    
                    # Accumulate tool calls
                    if chunk.additional_kwargs.get("tool_calls"):
                        tool_calls_raw.append(chunk.additional_kwargs["tool_calls"])
                
                # Update token metric estimation (approximate calculation)
                # Input tokens: rough character estimate
                prompt_len = sum(len(m.content) for m in messages)
                self.metrics.record_tokens(
                    prompt=int(prompt_len / 4),
                    completion=int((len(text_content) + 100) / 4)
                )
                
                # Process gathered message
                # Parse tool calls from raw chunk pieces
                parsed_tool_calls = []
                if tool_calls_raw:
                    # Merge tool call chunks (OpenAI sends tool calls in chunks with indices)
                    merged_calls = {}
                    for call_list in tool_calls_raw:
                        for call in call_list:
                            idx = call.get("index", 0)
                            if idx not in merged_calls:
                                merged_calls[idx] = {
                                    "id": call.get("id", ""),
                                    "type": "function",
                                    "function": {"name": "", "arguments": ""}
                                }
                            if call.get("id"):
                                merged_calls[idx]["id"] = call["id"]
                            if call.get("function", {}).get("name"):
                                merged_calls[idx]["function"]["name"] += call["function"]["name"]
                            if call.get("function", {}).get("arguments"):
                                merged_calls[idx]["function"]["arguments"] += call["function"]["arguments"]
                    
                    for call in merged_calls.values():
                        try:
                            # Parse args string into dictionary
                            args_str = call["function"]["arguments"]
                            call["function"]["arguments"] = json.loads(args_str) if args_str else {}
                            parsed_tool_calls.append(call)
                        except Exception as e:
                            logger.error(f"Failed to parse tool call args: {str(e)}")
                            # Keep args as is or fallback
                            call["function"]["arguments"] = {"raw": args_str}
                            parsed_tool_calls.append(call)

                # Create AI message structure
                ai_message = AIMessage(
                    content=text_content,
                    tool_calls=[
                        {
                            "name": tc["function"]["name"],
                            "args": tc["function"]["arguments"],
                            "id": tc["id"],
                            "type": "tool_call"
                        } for tc in parsed_tool_calls
                    ] if parsed_tool_calls else None
                )
                
                messages.append(ai_message)
                last_message = ai_message
                
                if not parsed_tool_calls:
                    # No tool calls: LLM has finished its reasoning and given a final response
                    agent_finished = True
                    # If this was iteration 1, we streamed text as "thought". Let's notify UI to copy it to "answer".
                    if iteration == 1:
                        yield self._format_sse("transition_to_answer", {"text": text_content})
                    break
                
                # If we are in iteration 1 and text content was generated along with tool calls, 
                # we record it as a completed thought block
                if iteration == 1 and text_content:
                    yield self._format_sse("thought_complete", {"text": text_content})
                
                # Multi-tool chaining: Execute all tool calls in parallel/sequence
                yield self._format_sse("status", {"message": f"Executing {len(parsed_tool_calls)} tool(s)..."})
                
                tool_tasks = []
                for tool_call in parsed_tool_calls:
                    tool_name = tool_call["function"]["name"]
                    tool_args = tool_call["function"]["arguments"]
                    tool_id = tool_call["id"]
                    
                    yield self._format_sse("action", {
                        "tool": tool_name,
                        "input": tool_args,
                        "tool_call_id": tool_id
                    })
                    
                    # Schedule execution
                    tool_tasks.append(self._execute_tool_wrapper(tool_name, tool_args, tool_id))
                
                # Execute all tools concurrently
                tool_results = await asyncio.gather(*tool_tasks)
                
                # Append all ToolMessages and stream observations
                for tool_msg, duration, success in tool_results:
                    messages.append(tool_msg)
                    
                    # Stream observation to client
                    yield self._format_sse("observation", {
                        "tool": tool_msg.name,
                        "output": tool_msg.content,
                        "tool_call_id": tool_msg.tool_call_id,
                        "duration": round(duration, 3),
                        "success": success
                    })
                    
            if not agent_finished:
                # Reached max iterations without finishing
                yield self._format_sse("error", {"message": "Agent execution halted: Exceeded maximum iterations."})
                # Create default closing response
                ai_message = AIMessage(content="I apologize, but I had to halt because the problem required too many tool calls. Please narrow your query.")
                messages.append(ai_message)
                last_message = ai_message
                yield self._format_sse("answer", {"token": ai_message.content})

            # Save the final AI response to Redis chat history
            if last_message:
                history_manager.add_message(last_message)
                
            # 3. Finalize Metrics
            self.metrics.complete()
            execution_duration = self.metrics.total_duration
            metrics_dict = self.metrics.to_dict()
            
            # 4. Record Analytics to Redis
            tool_analytics_service.record_execution_analytics(
                self.session_id,
                execution_duration,
                metrics_dict["tool_calls"]
            )
            
            # Yield final metrics SSE
            yield self._format_sse("metrics", metrics_dict)
            yield self._format_sse("status", {"message": "Finished successfully."})
            
            # 5. Background summarization check (non-blocking)
            try:
                memory_summarizer.check_and_summarize(self.session_id)
            except Exception as e:
                logger.error(f"Post-run memory summarization failed: {str(e)}")
                
        except Exception as e:
            logger.error(f"Agent execution encountered an unhandled exception: {str(e)}", exc_info=True)
            yield self._format_sse("error", {"message": f"Agent Error: {str(e)}"})
            
    async def _execute_tool_wrapper(self, tool_name: str, tool_args: Dict[str, Any], tool_id: str) -> tuple[ToolMessage, float, bool]:
        """Runs tool in executor to prevent blocking, enforcing timeout and retry logic."""
        start_time = time.time()
        success = True
        
        if tool_name not in TOOLS_MAP:
            duration = time.time() - start_time
            self.metrics.record_tool_call(tool_name, duration, success=False)
            return ToolMessage(
                content=f"Error: Tool '{tool_name}' is not supported.",
                tool_call_id=tool_id,
                name=tool_name
            ), duration, False

        tool_func = TOOLS_MAP[tool_name]
        loop = asyncio.get_event_loop()
        
        # Enforce execution timeout context
        try:
            # Wrap the tool invocation in asyncio timeout
            # Extract query/expression/file_name depending on arguments
            # Simple fallback to passing arguments as keyword arguments
            
            # Tavily / SerpAPI might accept a 'query' key. Calculator accepts 'expression'.
            # File reader accepts 'file_name'.
            # Let's extract them safely or inspect arguments.
            arg_val = ""
            if "query" in tool_args:
                arg_val = tool_args["query"]
            elif "expression" in tool_args:
                arg_val = tool_args["expression"]
            elif "file_name" in tool_args:
                arg_val = tool_args["file_name"]
            elif "dummy" in tool_args:
                arg_val = tool_args["dummy"]
            else:
                # Grab first argument value if present
                if tool_args:
                    arg_val = list(tool_args.values())[0]

            logger.info(f"Running tool {tool_name} with arg: {arg_val}")
            
            # Execute in thread pool to prevent blocking the async loop
            tool_call_coro = loop.run_in_executor(None, tool_func.invoke, arg_val)
            output = await asyncio.wait_for(tool_call_coro, timeout=settings.AGENT_TIMEOUT_SECONDS)
            
            # Check if output indicates an error message
            if isinstance(output, str) and output.startswith("Error:"):
                success = False

        except asyncio.TimeoutError:
            logger.error(f"Tool {tool_name} timed out after {settings.AGENT_TIMEOUT_SECONDS}s")
            output = f"Error: Tool '{tool_name}' execution timed out after {settings.AGENT_TIMEOUT_SECONDS} seconds."
            success = False
        except Exception as e:
            logger.error(f"Tool {tool_name} execution error: {str(e)}")
            output = f"Error: Failed to execute tool '{tool_name}'. Details: {str(e)}"
            success = False
            
        duration = time.time() - start_time
        self.metrics.record_tool_call(tool_name, duration, success)
        
        return ToolMessage(
            content=str(output),
            tool_call_id=tool_id,
            name=tool_name
        ), duration, success

    def _format_sse(self, event_type: str, data: Any) -> str:
        """Formats the payload into Server-Sent Events standard."""
        return f"event: {event_type}\ndata: {json.dumps(data)}\n\n"
