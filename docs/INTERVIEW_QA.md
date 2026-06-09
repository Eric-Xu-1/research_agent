# 项目面试 QA 问答集

> 基于 Qwen + Tavily 智能研究助手项目的技术讨论整理。  
> 采用面试对话形式，语言力求通俗易懂，同时保留必要的技术深度。

---

## Q1：这个项目的难点是什么？

**面试官：** 你先整体介绍一下，这个项目的难点主要在哪里？

**候选人：** 这个项目是一个基于 LangGraph 的联网研究 Agent，难点不在「调一次 API 回答问题」，而在把**搜索、推理、引用、流式展示**串成一条可靠链路。我觉得可以分成四块：

**第一，Agent 图编排。** 流程不是线性的，而是「生成搜索词 → 并行搜索 → 反思 → 可能再搜 → 写最终答案」。要处理动态分支、条件路由和状态合并，这是后端最核心的复杂度。

**第二，引用溯源。** 原版 Gemini 有 `grounding_metadata` 自动标注来源，我们迁到 Qwen + Tavily 后，需要自己实现「检索 → 短链标注 → 最终替换」的引用机制。

**第三，反思循环。** 系统要自动判断信息够不够、生成追问，还要在质量和成本之间找平衡。High 档位一次请求可能触发很多次 LLM 和 Tavily 调用。

**第四，全栈协作。** 前端要用 LangGraph SDK 做 SSE 流式接收，把各节点事件映射成研究活动时间线，开发和生产的部署路径也要对齐。

**面试官：** 如果只能抓一个最核心的点呢？

**候选人：** 我会选 **LangGraph 图编排 + 自建引用机制**。前者决定 Agent 能不能稳定跑通，后者决定答案是否可信、来源是否可追溯。

---

## Q2：并行难在哪里？本项目是怎么解决的？

**面试官：** 你提到并行搜索，并行到底难在哪？你们怎么做的？

**候选人：** 这里的并行，不是手写多线程，而是 LangGraph 的 **Map-Reduce 式编排**：一条 query 生成多条搜索词，然后同时跑多个 `web_research`，最后再合并结果。

**难点主要有四个：**

1. **分支数量是动态的。** 搜几条不是写死的，取决于 Effort 档位和 LLM 生成的 query 数量，运行时才知道。
2. **扇出和扇入。** 一路要变成多路并行，多路全部完成后才能进入单一的 `reflection`，不能重复执行，也不能丢结果。
3. **状态合并。** 多个分支都写 `sources_gathered`、`web_research_result` 这些字段，如果用默认覆盖逻辑，后完成的分支会把前面的盖掉。
4. **引用 ID 不能冲突。** 并行时如果共用同一套编号，短链 `cite.local/0-0` 会撞车，最后替换真实 URL 时会出错。

**面试官：** 那你们怎么解决？

**候选人：** 主要靠三套机制：

**第一，用 `Send` 做动态扇出。**  
`generate_query` 产出搜索词列表后，条件边函数返回多个 `Send("web_research", payload)`，每个分支只拿到自己的 `search_query` 和 `id`。

**第二，用 `Annotated[list, operator.add]` 做合并。**  
全局状态里列表字段声明成 `operator.add`，每个分支返回单元素列表，LangGraph 自动拼接，而不是覆盖。

**第三，用分支 `id` 保证引用唯一。**  
每个并行分支有独立 `id`，短链格式是 `https://cite.local/{query_id}-{idx}`。反思后追问时，`id` 从 `number_of_ran_queries` 往后续编，避免和上一轮冲突。

**面试官：** 能举个具体例子吗？

**候选人：** 可以。Medium 档位会生成 3 条搜索词，于是同时起 3 个 `web_research`：

- 分支 0：`id=0`，短链 `0-0`、`0-1`…
- 分支 1：`id=1`，短链 `1-0`、`1-1`…
- 分支 2：`id=2`，短链 `2-0`、`2-1`…

三路都完成后，摘要和来源合并成完整列表，再进入一次 `reflection`。如果还要追问，就再 `Send` 一批新的 `web_research`。

**面试官：** 如果自己不用 LangGraph 写呢？

**候选人：** 就得自己 `asyncio.gather` 并发请求，再手写屏障等待、手动 `extend` 合并结果，还要维护全局 citation 计数器。LangGraph 把这些编排细节封装掉了，我们主要写业务节点逻辑。

---

## Q3：引用机制是怎么做的？

**面试官：** 没有 Gemini grounding 之后，引用怎么做？

**候选人：** 我们用的是 **「Tavily 检索 → 短链标注 → 最终替换」** 三段式。

**面试官：** 为什么要用短链，不让模型直接写 URL？

**候选人：** 三个原因：

1. 真实 URL 很长，占 token，Prompt 容易膨胀。
2. LLM 容易截断或改错 URL。
3. 我们需要一个稳定的中间 ID，最后统一替换成真实链接。

所以中间态用假域名 `https://cite.local/{query_id}-{idx}`，它不会真的被访问，只是占位符。

**面试官：** 具体流程呢？

**候选人：** 可以按四步理解：

**Step 1：Tavily 返回网页结果**  
每条有 `title`、`url`、`content`。

**Step 2：`prepare_tavily_sources` 构建元数据**  
为每条结果生成：

| 字段 | 含义 |
|------|------|
| `label` | 展示标签，如 `bbc` |
| `short_url` | 中间短链，如 `cite.local/0-0` |
| `value` | 真实 URL |
| `title` | 页面标题 |

**Step 3：LLM 写摘要和答案时照抄短链**  
Prompt 强制要求用 `[label](short_url)` 格式，例如 `[bbc](https://cite.local/0-0)`。

**Step 4：`finalize_answer` 批量替换**  
遍历 `sources_gathered`，把正文里出现的短链换成真实 URL，并且只保留正文实际引用到的来源。

**面试官：** 并行搜索时引用不会乱吗？

**候选人：** 不会，因为每个分支的 `query_id` 不同。分支 0 是 `0-x`，分支 1 是 `1-x`，全局命名空间不重叠。多轮追问时 `id` 继续往后编号。

**面试官：** 前端还要额外解析吗？

**候选人：** 不用。后端替换完成后就是标准 Markdown 链接，前端 `react-markdown` 渲染成可点击的 Badge 样式链接，新标签页打开。

---

## Q4：搜索逻辑是怎么跑的？

**面试官：** 说一下你们 Agent 的搜索逻辑。

**候选人：** 整体是一个循环，不是「搜一次就答」：

```
用户提问 → 生成搜索词 → 并行 Web 搜索 → 反思够不够 → 不够再搜 → 写最终答案
```

真正调用 Tavily 的只有 `web_research` 节点，其它节点负责「决定搜什么」和「决定要不要继续搜」。

**面试官：** 第一阶段做什么？

**候选人：** `generate_query`。  
用 qwen-turbo 把用户问题转成若干条适合搜索引擎的 query，输出是结构化 JSON，比如：

```json
{
  "rationale": "需要查决赛结果和权威报道",
  "query": ["Euro 2024 winner", "2024欧洲杯决赛冠军"]
}
```

取前 N 条，N 由 Effort 控制：Low=1，Medium=3，High=5。

**面试官：** 第二阶段呢？

**候选人：** `web_research`，每条 query 一个并行分支：

1. 调 Tavily 搜索
2. 把结果转成带短链的上下文
3. 用 qwen-turbo 写成带引用的研究摘要

这里要注意：**LLM 不直接上网**，上网是 Tavily 做的，LLM 只处理 Tavily 返回的文本。

**面试官：** 第三阶段？

**候选人：** `reflection`。  
把所有摘要拼起来，用 reasoning model（如 qwen-plus）判断信息是否充分，输出：

- `is_sufficient`：够不够
- `knowledge_gap`：缺什么
- `follow_up_queries`：下一轮搜什么

**面试官：** 怎么决定停下来？

**候选人：** `evaluate_research` 做路由，满足任一条件就停：

1. `is_sufficient == true`
2. `research_loop_count >= max_research_loops`

否则就对 `follow_up_queries` 再发起一轮并行 `web_research。Low 最多 1 轮，Medium 3 轮，High 10 轮。

**面试官：** 最后一步？

**候选人：** `finalize_answer`。  
不再搜新内容，而是综合所有摘要写最终答案，并把短链引用替换成真实 URL。

**面试官：** 一次 Medium 请求大概多少调用？

**候选人：** 粗估：

- Qwen 生成搜索词：1 次
- Tavily + 摘要：初始 3 次，追问可能再加
- 反思：1～3 次
- 最终答案：1 次

所以 Medium 大概 4～8 次 Qwen、3～9 次 Tavily。

---

## Q5：Tavily 搜一次返回什么？

**面试官：** Tavily 搜一次，具体出来的是什么？

**候选人：** 在本项目里，一次 `tavily.invoke` 就是拿**一条 query** 去搜，返回一个字典，核心是 `results` 列表。默认最多 5 条网页，因为配置了 `tavily_max_results=5`，`search_depth="advanced"`。

**面试官：** 每条 result 有什么字段？

**候选人：**

| 字段 | 含义 | 项目是否使用 |
|------|------|-------------|
| `title` | 网页标题 | ✅ |
| `url` | 真实链接 | ✅ |
| `content` | 与 query 最相关的正文片段 | ✅（截到 800 字） |
| `score` | 相关度分数 | ❌ |
| `raw_content` | 整页内容 | ❌（未开启） |

**面试官：** 和 Google 搜索返回有什么区别？

**候选人：** Tavily 不是只给链接列表，而是 **搜索 + 抓页 + 抽取相关片段**。`content` 是它已经帮你从网页里提炼出来的文本，可以直接喂给 LLM，这也是后面能做研究摘要的前提。

**面试官：** 项目里怎么用它？

**候选人：** 代码里只取 `search_response.get("results", [])`，然后交给 `prepare_tavily_sources`：

- 生成 `sources_gathered` 引用元数据
- 拼成 Prompt 上下文给 Qwen 写摘要

**面试官：** 一次用户提问会搜多少次？

**候选人：** 取决于并行 query 数和反思轮次。比如 Medium 档位初始 3 条 query 并行，就是 3 次 Tavily，每次最多 5 条网页，理论上初始最多 15 条来源；如果反思后还要追问，就继续加。

---

## 附录：高频追问速答

**面试官：** 这个项目的技术栈？

**候选人：** 前端 React + LangGraph SDK；后端 LangGraph + FastAPI；LLM 是 Qwen（DashScope 兼容接口）；搜索是 Tavily。

**面试官：** 为什么从 Gemini 迁到 Qwen + Tavily？

**候选人：** 主要是为了可控性和可替换性。Qwen 负责推理和生成，Tavily 负责联网检索，引用机制自己实现，不依赖单一平台的 grounding 能力。

**面试官：** 如果 LLM 没按格式写引用怎么办？

**候选人：** 短链替换依赖正文里出现完整的 `short_url`。如果模型没写，或者改了一个字符，这条来源就不会被替换，也可能没有可点击链接。这是当前方案的主要局限之一。

**面试官：** 怎么控制成本？

**候选人：** 调低 Effort 档位、选用 qwen-turbo、减少 `tavily_max_results` 和 `max_research_loops`。Low 档位最适合快速验证，High 适合深度研究。

---

## 相关文档

- [README.md](../README.md) — 项目介绍与快速开始
- [TECHNICAL.md](./TECHNICAL.md) — 架构与实现细节





----



项目名称： 基于 LangGraph 的联网智能研究助手

技术栈： LangGraph · Qwen · Tavily · React · FastAPI · SSE

简历描述（任选 2～3 条）：

- 基于 LangGraph 搭建多节点研究 Agent，实现「生成搜索词 → 并行检索 → 反思追问 → 合成答案」闭环流程
- 使用 `Send` + `operator.add` 实现多路并行 Web 搜索与结果合并，支持按 Effort 档位动态调节搜索深度
- 设计 Tavily 检索 + 短链引用 + 最终 URL 替换的溯源方案，输出带可点击来源的研究报告

> *基于 LangGraph + Qwen + Tavily 的全栈联网研究 Agent，支持并行搜索、反思迭代、引用溯源与流式交互。*



