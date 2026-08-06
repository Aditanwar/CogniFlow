# CogniFlow AI - Autonomous ReAct Agent Platform

CogniFlow AI is a production-grade, enterprise-ready autonomous agent platform that implements the **ReAct (Reason + Act)** framework. It features native OpenAI function-calling, dynamic multi-tool chaining, streaming Server-Sent Events (SSE), persistent Redis conversation memory with automated 24-hour TTL, and background LLM context summarization.

The frontend is built on **Next.js 15 (App Router)** and **TailwindCSS**, rendering a beautiful dark UI that showcases a real-time reasoning activity timeline, memory inspectors, and tool analytics dashboards.

---

## 🏗️ System Architecture

```mermaid
graph TD
    User([User Client]) <-->|SSE Streaming / REST API| API[FastAPI Server]
    
    subgraph Backend [FastAPI Backend]
        API <--> Router[Endpoints Router]
        Router <--> Agent[ReAct Agent Engine]
        Agent <--> Tools[Custom Tools Registry]
        Agent <--> Memory[Redis Memory Manager]
        Agent <--> Summarizer[Memory Summarizer Service]
        Agent <--> Analytics[Tool Analytics Service]
    end
    
    subgraph Data [Data & State Layer]
        Memory <--> Redis[(Redis Cache)]
        Analytics <--> Redis
    end

    subgraph External [External Services]
        Agent <--> OpenAI[OpenAI GPT-4o-mini API]
        Tools <--> Tavily[Tavily Search API]
        Tools <--> SerpAPI[SerpAPI Engine]
    end
```

---

## 🚀 Key Features & Platform Capabilities

- **ReAct Reasoning Loop**: Implements the autonomous loops (Question → Thought → Action → Observation → Final Answer) dynamically decided by the LLM.
- **Server-Sent Events (SSE)**: Streams thinking tokens, selected tools, parameters, output observations, and final responses token-by-token.
- **Microservice Containerization**: Fully dockerized with a single-command startup (`docker compose up --build`).
- **Safeguarded Tool Calling Registry**:
  - `search_web`: Integrates Tavily and SerpAPI with query retries.
  - `calculator`: Safe mathematical expression solver using `numexpr` (restricts Python namespaces).
  - `read_file`: Reads user attachments (.txt, .md, .pdf) in an isolated sandbox uploads folder.
  - `get_time`: Evaluates UTC timestamps to answer temporal queries.
- **Redis State Memory with TTL**: Automatically stores messages (`chat:{session_id}`) and stats (`metadata:{session_id}`) in Redis with a 24-hour TTL.
- **LLM Memory Summarization**: Monitors context length. When history exceeds 10 messages, older messages are summarized into metadata and trimmed from active memory, keeping context tokens low.
- **Dynamic Analytics Dashboard**: Tracks total tool calls, running average response time, most active tool, and renders a live Recharts bar chart of tool distribution.

---

## 🛠️ Tech Stack

- **Backend**: Python 3.12, FastAPI, LangChain, OpenAI API, Redis, Pydantic v2, Uvicorn, pytest
- **Frontend**: Next.js 15, React 19, TypeScript, TailwindCSS v4, Recharts, Framer Motion, Lucide Icons
- **Infrastructure**: Docker, Docker Compose, Redis Container

---

## 📖 API Documentation

### `POST /api/chat`
Starts the agent execution loop and streams back SSE events.
- **Request Body**:
  ```json
  {
    "query": "What is the current UTC time?",
    "session_id": "optional-uuid-here"
  }
  ```
- **SSE Stream Channels**:
  - `event: status`: Simple execution state updates.
  - `event: thought`: Tokens representing the agent's internal reasoning.
  - `event: action`: Informs the client that a tool was selected.
  - `event: observation`: Informs the client of the tool's return result.
  - `event: answer`: Tokens representing the final answer.
  - `event: metrics`: Returns JSON of duration and token logs.

### `POST /api/upload`
Uploads file attachments into the agent sandboxed environment folder.
- **Payload**: `multipart/form-data` with key `file` (Supports `.txt`, `.md`, `.pdf` up to 10MB).

### `GET /api/sessions`
Returns a list of all active session metadata and remaining TTL.

### `GET /api/session/{id}`
Returns all raw message entries and metadata details stored in Redis.

### `DELETE /api/session/{id}`
Wipes chat logs and metadata keys for the session.

### `GET /api/health`
Returns system status diagnostics.

---

## 📂 Project Structure

```text
CogniFlow/
├── backend/
│   ├── app/
│   │   ├── agents/          # ReAct Agent loop & callbacks
│   │   ├── api/             # FastAPI Endpoints
│   │   ├── config/          # Pydantic Settings
│   │   ├── memory/          # Redis Connection & BaseChatMessageHistory
│   │   ├── schemas/         # Pydantic Request/Response models
│   │   ├── services/        # Summarizer & Analytics
│   │   ├── tools/           # Web Search, Calculator, File Reader
│   │   ├── utils/           # Structured Logger & Metrics
│   │   └── main.py          # FastAPI Startup
│   ├── tests/               # Pytest suite
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/             # Page layouts and styles
│   │   └── components/      # Sidebar, Chat, Timeline, Memory, Dashboard
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 🏁 Getting Started (Docker Compose)

The easiest way to run the entire stack is using Docker Compose.

1. **Clone & Open Workspace**:
   Make sure you are in the project root folder.

2. **Configure Environment Variables**:
   Copy `.env.example` to `.env` and fill in your keys:
   ```bash
   cp .env.example .env
   ```
   Add your `OPENAI_API_KEY`. (Optional: Add `TAVILY_API_KEY` or `SERPAPI_API_KEY` for web search).

3. **Start Containers**:
   ```bash
   docker compose up --build
   ```
   - FastAPI Backend will run at: `http://localhost:8000`
   - Next.js Frontend will run at: `http://localhost:3000`
   - Redis will run at: `http://localhost:6379`

---

## 🧑‍💻 Local Development Setup (Manual)

If you prefer to run services locally without Docker:

### Backend Setup
1. Navigate to `/backend` directory.
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start Redis locally (e.g. `redis-server`).
5. Run the FastAPI dev server:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```

### Frontend Setup
1. Navigate to `/frontend` directory.
2. Install dependencies:
   ```bash
   npm install --legacy-peer-deps
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Access the web app at `http://localhost:3000`.

---

## 🧪 Seed Data & Manual Testing Guides

Use these test prompt sequences to demonstrate the agent's advanced capabilities:

### Test Case 1: Multi-Tool Chaining (Time + Math)
- **Prompt**: `What is the current UTC time? Multiply the current hour by 15.6`
- **Expected Agent Behavior**:
  1. Invokes `get_time` tool to fetch the UTC date-time string.
  2. Extracts the current hour (e.g., 16).
  3. Invokes the `calculator` tool with expression `16 * 15.6`.
  4. Outputs the final calculated answer.
  5. The timeline panel should show 2 tool call steps.

### Test Case 2: Web Search & Reasoning
- **Prompt**: `Who won the latest Formula 1 Grand Prix race?`
- **Expected Agent Behavior**:
  1. Recognizes it doesn't know real-time events.
  2. Invokes `search_web` with a search query.
  3. Extracts the winner and context details.
  4. Formulates a structured final reply.

### Test Case 3: Sandboxed File Context
- **Setup**: Create a file named `sample.txt` containing: `The secret key code is: AX-88092-CF. Please secure this.`
- **Test**: Click the attachment button, select `sample.txt`, and click upload.
- **Prompt**: `Read the uploaded file sample.txt. What is the secret key code mentioned inside it?`
- **Expected Agent Behavior**:
  1. Invokes the `read_file` tool passing `sample.txt` as argument.
  2. Reads the contents, extracts `AX-88092-CF`.
  3. Outputs the correct code value.
