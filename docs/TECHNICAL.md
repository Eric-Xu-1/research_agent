# 技术文档：Qwen + Tavily 研究 Agent

本文档说明系统的架构设计、Agent 执行流程、引用机制，以及前后端如何协作。

---

## 1. 系统架构

```mermaid
flowchart TB
    subgraph Frontend["React 前端 (localhost:5173)"]
        UI[InputForm / ChatMessagesView]
        SDK[LangGraph SDK useStream]
    end

    subgraph Backend["LangGraph 后端 (localhost:2024)"]
        GQ[generate_query]
        WR[web_research]
        RF[reflection]
        FA[finalize_answer]
    end

    subgraph External["外部服务"]
        Qwen[DashScope / Qwen]
        Tavily[Tavily Search API]
    end

    UI --> SDK
    SDK -->|HTTP SSE| GQ
    GQ -->|structured output| Qwen
    GQ -->|Send 并行| WR
    WR --> Tavily
    Tavily --> WR
    WR -->|总结摘要| Qwen
    WR --> RF
    RF -->|structured output| Qwen
    RF -->|充分| FA
    RF -->|追问| WR
    FA -->|最终答案| Qwen
    FA --> SDK
    SDK --> UI
```

### 1.1 组件职责

| 层级 | 技术 | 职责 |
|------|------|------|
| 前端 | React + `@langchain/langgraph-sdk` | 用户交互、流式接收 Agent 事件、展示活动时间线 |
| 编排 | LangGraph `StateGraph` | 定义节点、条件分支、并行 Map-Reduce |
| LLM | Qwen via DashScope OpenAI 兼容 API | 生成搜索词、总结搜索结果、反思、写最终答案 |
| 搜索 | Tavily Search API | 返回结构化网页结果（url / title / content） |
| 部署 | LangGraph API + FastAPI | 开发时 `langgraph dev`，生产时 Docker 多阶段构建 |

---

## 2. Agent 图（LangGraph）

核心定义在 `backend/src/agent/graph.py`，由 4 个节点和 2 条条件边组成。

```mermaid
flowchart LR
    START((START)) --> generate_query
    generate_query -->|"Send × N"| web_research
    web_research --> reflection
    reflection -->|"知识缺口"| web_research
    reflection -->|"信息充分"| finalize_answer
    finalize_answer --> END((END))
```

### 2.1 节点详解

#### `generate_query` — 生成初始搜索词

**输入**：用户消息（`messages`）、初始搜索词数量（`initial_search_query_count`）

**处理**：
1. 从对话历史提取研究主题（`utils.get_research_topic`）
2. 调用 Qwen + `with_structured_output(SearchQueryList)` 生成 JSON 格式搜索词列表
3. 截取前 N 条作为初始查询

**输出**：`search_query: list[str]`

**模型**：`query_generator_model`（默认 `qwen-turbo`）

#### `web_research` — 搜索并总结（可并行）

**触发方式**：LangGraph `Send` 机制，每条搜索词 spawn 一个独立分支。

**处理**：
1. 调用 `TavilySearch.invoke(query)` 获取网页结果
2. `utils.prepare_tavily_sources` 构建引用元数据 + Prompt 上下文
3. Qwen 根据搜索结果生成带短链引用的研究摘要
4. 若内容触发审核，自动降级为仅使用标题/URL 重试

**输出**：
- `sources_gathered` — 引用元数据列表
- `web_research_result` — 摘要文本
- `search_query` — 本次使用的查询词

**模型**：`query_generator_model`（默认 `qwen-turbo`）

#### `reflection` — 反思与追问

**处理**：
1. 将所有 `web_research_result` 拼接为上下文
2. Qwen + `with_structured_output(Reflection)` 判断信息是否充分
3. 若不充分，生成 `follow_up_queries` 列表
4. `research_loop_count` 自增

**输出**：
- `is_sufficient: bool`
- `knowledge_gap: str`
- `follow_up_queries: list[str]`

**模型**：前端传入的 `reasoning_model`（默认 `qwen-plus`）

#### `evaluate_research` — 条件路由（非独立节点）

```python
if is_sufficient or research_loop_count >= max_research_loops:
    → finalize_answer
else:
    → Send("web_research", follow_up_query) × M
```

#### `finalize_answer` — 合成最终答案

**处理**：
1. 拼接所有研究摘要 + 用户问题
2. Qwen 生成完整回答（含 Markdown 短链引用）
3. **短链替换**：遍历 `sources_gathered`，将 `short_url` 替换为真实 `value`（URL）
4. 仅保留正文中实际引用的来源

**输出**：`messages: [AIMessage]`、`sources_gathered`

**模型**：`reasoning_model` 或 `answer_model`（默认 `qwen-max`）

---

## 3. 状态管理

`backend/src/agent/state.py` 定义 Graph 的 TypedDict 状态。

### 3.1 OverallState（全局状态）

| 字段 | 聚合方式 | 说明 |
|------|---------|------|
| `messages` | `add_messages` | 对话历史 |
| `search_query` | `operator.add` | 所有已执行的搜索词 |
| `web_research_result` | `operator.add` | 各次搜索的摘要 |
| `sources_gathered` | `operator.add` | 引用元数据 |
| `initial_search_query_count` | 覆盖 | 初始搜索词数（前端 Effort 控制） |
| `max_research_loops` | 覆盖 | 最大反思轮次 |
| `research_loop_count` | 覆盖 | 当前已执行轮次 |
| `reasoning_model` | 覆盖 | 前端选择的 Qwen 模型 |

`Annotated[list, operator.add]` 使并行 `web_research` 分支的结果自动合并。

### 3.2 并行执行机制

```python
def continue_to_web_research(state):
    return [
        Send("web_research", {"search_query": q, "id": idx})
        for idx, q in enumerate(state["search_query"])
    ]
```

LangGraph 的 `Send` API 实现 Map-Reduce：N 条搜索词 → N 个并行 `web_research` → 结果合并 → 进入 `reflection`。

---

## 4. 引用机制

原 Gemini 方案依赖 `grounding_metadata` 自动标注引用。迁移到 Qwen + Tavily 后，采用 **「Tavily 检索 → 短链标注 → 最终替换」** 三段式。

### 4.1 短链设计

```python
short_url = f"https://cite.local/{query_id}-{result_idx}"  # 中间态
value     = "https://www.example.com/article"               # 真实 URL
label     = "example"                                       # 域名短标签
```

**为什么用短链？**
- 减少 Prompt 中的 token 消耗
- 避免 LLM 在总结时截断或篡改长 URL
- 便于在最终输出前批量替换

### 4.2 引用流水线

```
Tavily 返回 results
    ↓
prepare_tavily_sources()  →  sources_gathered + search_context
    ↓
Qwen 总结（Prompt 要求使用 [label](short_url) 格式）
    ↓
finalize_answer()  →  short_url 替换为真实 URL
    ↓
前端 ReactMarkdown 渲染可点击链接
```

### 4.3 Prompt 约束

`prompts.py` 中三处 Prompt 均强制引用格式：

- `web_searcher_instructions`：「Every important claim should include at least one citation marker」
- `answer_instructions`：「Include the sources... using markdown format. THIS IS A MUST.」

---

## 5. LLM 接入

`backend/src/agent/llm.py` 通过 DashScope 的 **OpenAI 兼容接口** 调用 Qwen：

```python
ChatOpenAI(
    model=model,
    api_key=DASHSCOPE_API_KEY,
    base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
)
```

**结构化输出**：`generate_query` 和 `reflection` 节点使用 `llm.with_structured_output(PydanticModel)`，确保返回可解析的 JSON。

| 节点 | 默认模型 | 用途 |
|------|---------|------|
| generate_query / web_research | qwen-turbo | 快速生成搜索词和摘要 |
| reflection | qwen-plus | 知识缺口分析 |
| finalize_answer | qwen-max | 高质量最终答案 |

前端传入的 `reasoning_model` 会覆盖 reflection 和 finalize_answer 的模型选择。

---

## 6. 配置系统

`backend/src/agent/configuration.py` 的 `Configuration` 类支持两种注入方式：

1. **环境变量**：如 `QUERY_GENERATOR_MODEL=qwen-turbo`
2. **LangGraph configurable**：运行时通过 `config["configurable"]` 传入

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `query_generator_model` | qwen-turbo | 搜索词生成 + 搜索摘要 |
| `reflection_model` | qwen-plus | 反思节点 |
| `answer_model` | qwen-max | 最终答案 |
| `tavily_max_results` | 5 | 每次 Tavily 搜索返回条数 |
| `number_of_initial_queries` | 3 | 初始搜索词数 |
| `max_research_loops` | 2 | 最大反思轮次 |

前端 Effort 档位映射（`App.tsx`）：

| Effort | initial_search_query_count | max_research_loops |
|--------|---------------------------|-------------------|
| low | 1 | 1 |
| medium | 3 | 3 |
| high | 5 | 10 |

---

## 7. 前端实现

### 7.1 流式交互

`App.tsx` 使用 `@langchain/langgraph-sdk/react` 的 `useStream` hook：

```typescript
const thread = useStream({
  apiUrl: "http://localhost:2024",  // 开发环境
  assistantId: "agent",
  messagesKey: "messages",
  onUpdateEvent: (event) => { /* 更新活动时间线 */ },
});
```

提交请求时携带 Graph 状态字段：

```typescript
thread.submit({
  messages: newMessages,
  initial_search_query_count,
  max_research_loops,
  reasoning_model: model,
});
```

### 7.2 活动时间线

`onUpdateEvent` 监听各节点完成事件，映射为 UI 时间线条目：

| 事件 | 展示 |
|------|------|
| `generate_query` | 生成的搜索词 |
| `web_research` | 收集的来源数量 |
| `reflection` | 分析研究摘要 |
| `finalize_answer` | 合成最终答案 |

### 7.3 消息渲染

- 用户消息 / AI 回答均通过 `react-markdown` 渲染
- 链接引用渲染为 Badge 样式的可点击标签
- AI 回答下方展示可折叠的 Research 活动时间线

---

## 8. 部署架构

### 8.1 开发模式

- 前端 Vite dev server（`:5173`），`base: "/app/"`
- 后端 `langgraph dev`（`:2024`）
- 前端直连后端 API URL

### 8.2 生产模式（Docker）

`Dockerfile` 两阶段构建：

1. **Stage 1**：Node 构建 React → `frontend/dist`
2. **Stage 2**：LangGraph API 镜像 + 安装 Python 依赖 + 挂载前端静态文件

`app.py` 将前端挂载到 `/app` 路径：

```python
app.mount("/app", StaticFiles(directory=build_path, html=True))
```

`docker-compose.yml` 启动 Redis + PostgreSQL + LangGraph API，端口映射 `8123:8000`。

---

## 9. API 调用估算

以 Medium Effort 为例，一次完整请求大约：

| 类型 | 次数 |
|------|------|
| Qwen 调用 | 4–8 次（生成词 1 + 摘要 3 + 反思 1–3 + 最终答案 1） |
| Tavily 调用 | 3–9 次（初始 3 + 可能的追问） |

**成本优化建议**：
- 低延迟：Effort = Low + qwen-turbo
- 高质量：Effort = High + qwen-max
- 调低 `tavily_max_results` 或 `max_research_loops`

---

## 10. 环境变量

```env
# backend/.env
DASHSCOPE_API_KEY=sk-xxxxxxxx
TAVILY_API_KEY=tvly-xxxxxxxx

# 可选：国际区 DashScope 端点
# DASHSCOPE_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1
```

| 变量 | 必需 | 说明 |
|------|------|------|
| `DASHSCOPE_API_KEY` | 是 | 阿里云百炼 API Key |
| `TAVILY_API_KEY` | 是 | Tavily 搜索 API Key |
| `DASHSCOPE_BASE_URL` | 否 | DashScope OpenAI 兼容端点 |
| `LANGSMITH_API_KEY` | 否 | LangSmith 追踪（Docker 部署） |

---

## 11. 文件索引

| 文件 | 职责 |
|------|------|
| `graph.py` | LangGraph 节点与边定义 |
| `llm.py` | Qwen 模型工厂 |
| `prompts.py` | 各节点 Prompt 模板 |
| `state.py` | Graph State TypedDict |
| `configuration.py` | 可配置参数 |
| `tools_and_schemas.py` | Pydantic 结构化输出 Schema |
| `utils.py` | 研究主题提取、Tavily 引用构建 |
| `app.py` | FastAPI 静态前端挂载 |
| `langgraph.json` | LangGraph 项目配置 |
| `examples/cli_research.py` | 命令行测试入口 |
