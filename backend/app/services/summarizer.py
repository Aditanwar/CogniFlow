from typing import List
from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, BaseMessage
from app.config.settings import settings
from app.utils.logger import logger
from app.memory.redis_memory import RedisChatMessageHistory, redis_memory_manager

class MemorySummarizer:
    def __init__(self):
        # Initialize LLM for summarization with lower temperature
        self.llm = ChatOpenAI(
            openai_api_key=settings.OPENAI_API_KEY,
            model="gpt-4o-mini",
            temperature=0.0
        )

    def summarize_messages(self, current_summary: str, messages_to_summarize: List[BaseMessage]) -> str:
        """Invokes OpenAI LLM to condense messages into a concise summary paragraph."""
        if not messages_to_summarize:
            return current_summary

        formatted_dialogue = []
        for msg in messages_to_summarize:
            role = "User" if isinstance(msg, HumanMessage) else "Agent"
            content = msg.content
            formatted_dialogue.append(f"{role}: {content}")
        
        dialogue_text = "\n".join(formatted_dialogue)
        
        prompt = (
            "You are a helpful system assistant. Summarize the following dialogue. "
            "Integrate it with the existing summary below if provided. "
            "Focus on key facts, questions asked, tool results, and the agent's decisions.\n\n"
            f"Existing Summary: {current_summary or 'None'}\n\n"
            f"New Dialogue to Summarize:\n{dialogue_text}\n\n"
            "Provide only the updated concise summary paragraph. Do not add any conversational filler."
        )
        
        try:
            response = self.llm.invoke([SystemMessage(content=prompt)])
            return str(response.content).strip()
        except Exception as e:
            logger.error(f"Error generating memory summary: {str(e)}")
            return current_summary

    def check_and_summarize(self, session_id: str, message_threshold: int = 10, keep_recent: int = 4):
        """Checks if conversation exceeds threshold, summaries oldest messages,
        updates Redis metadata, and trims history key.
        """
        history = redis_memory_manager.get_chat_history(session_id)
        messages = history.messages
        
        if len(messages) <= message_threshold:
            return

        logger.info(f"Session {session_id} has {len(messages)} messages. Exceeds threshold {message_threshold}. Trimming...")
        
        # Split history: oldest to summarize, and the most recent to keep intact
        split_idx = len(messages) - keep_recent
        to_summarize = messages[:split_idx]
        to_keep = messages[split_idx:]
        
        # Get existing summary from metadata
        metadata = redis_memory_manager.get_session_metadata(session_id)
        current_summary = metadata.get("summary", "")
        
        # Generate new summary
        new_summary = self.summarize_messages(current_summary, to_summarize)
        
        # Clear original redis chat list and rewrite only the kept messages
        history.clear()
        for msg in to_keep:
            history.add_message(msg)
            
        # Update metadata summary
        redis_memory_manager.update_session_metadata(session_id, {"summary": new_summary})
        logger.info(f"Memory summarized successfully for session {session_id}. Trimmed {split_idx} messages.")

memory_summarizer = MemorySummarizer()
