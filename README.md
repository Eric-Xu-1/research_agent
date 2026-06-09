# Qwen + Tavily 智能研究助手

基于 LangGraph 的全栈联网研究 Agent：用户提问后，系统自动生成搜索词、调用 Tavily 检索网页、反思知识缺口并迭代补充，最终由 Qwen 输出带引用来源的答案。

> 技术实现细节见 [docs/TECHNICAL.md](docs/TECHNICAL.md)

## 功能特性

- React 前端 + LangGraph 后端的全栈架构
- 多路并行 Web 搜索（Tavily）
- 反思循环：自动识别知识缺口并追问
- 带 Markdown 引用链接的最终答案
- 可调节 Effort 档位与 Qwen 模型
- 实时研究活动时间线

## 项目结构

```
├── frontend/          # React + Vite 前端
│   └── src/
│       ├── App.tsx              # LangGraph SDK 流式交互
│       └── components/          # 聊天界面、输入表单、活动时间线
├── backend/           # LangGraph Agent 后端
│   ├── src/agent/
│   │   ├── graph.py             # Agent 图定义（核心）
│   │   ├── llm.py               # Qwen 模型工厂
│   │   ├── prompts.py           # 各节点 Prompt
│   │   ├── state.py             # Graph 状态类型
│   │   ├── configuration.py     # 可配置参数
│   │   ├── tools_and_schemas.py # 结构化输出 Schema
│   │   ├── utils.py             # 引用构建工具
│   │   └── app.py               # FastAPI 静态前端挂载
│   └── examples/
│       └── cli_research.py      # 命令行测试入口
├── scripts/           # Windows 开发脚本
├── docs/              # 技术文档
├── Dockerfile         # 生产镜像构建
└── docker-compose.yml # Docker 部署
```

## 快速开始

### 1. 环境要求

- Node.js 18+
- Python 3.11+
- API Key（复制 `backend/.env.example` 为 `backend/.env` 并填写）：
  - `DASHSCOPE_API_KEY` — [阿里云百炼 / DashScope](https://dashscope.console.aliyun.com/)
  - `TAVILY_API_KEY` — [Tavily](https://tavily.com/)

### 2. 安装后端

```powershell
conda activate gflq   # 或使用其他 Python 3.11+ 环境
cd backend
pip install -e .
```

### 3. 安装前端

```powershell
cd frontend
npm install
```

### 4. 启动开发服务

**方式一：脚本（Windows）**

```powershell
.\scripts\dev-backend.ps1   # 终端 1
.\scripts\dev-frontend.ps1  # 终端 2
```

**方式二：手动启动**

```powershell
# 终端 1 - 后端
cd backend
langgraph dev

# 终端 2 - 前端
cd frontend
npm run dev
```

浏览器访问 `http://localhost:5173/app`。

## Agent 工作流程

```
用户提问 → 生成搜索词 → 并行 Web 搜索 → 反思（是否充分？）
                ↑                                    ↓ 不充分
                └────────── 追问搜索 ←───────────────┘
                                                     ↓ 充分
                                              生成最终答案
```

## 命令行测试

无需启动前端，可直接测试 Agent：

```powershell
cd backend
python examples/cli_research.py "2024年欧洲杯冠军是谁？" --reasoning-model qwen-plus
```

## Docker 部署

```powershell
docker build -t qwen-tavily-langgraph -f Dockerfile .
$env:DASHSCOPE_API_KEY="your-key"
$env:TAVILY_API_KEY="your-key"
docker-compose up
```

访问 `http://localhost:8123/app/`。

## 配置说明

| 前端 Effort | 初始搜索词数 | 最大反思轮次 |
|-------------|-------------|-------------|
| Low         | 1           | 1           |
| Medium      | 3           | 3           |
| High        | 5           | 10          |

| 模型 | 适用场景 |
|------|---------|
| qwen-turbo | 快速、低成本 |
| qwen-plus  | 平衡（默认） |
| qwen-max   | 高质量推理 |

## 技术栈

- **前端**：React 19、Vite、Tailwind CSS、LangGraph SDK
- **后端**：LangGraph、FastAPI、LangChain
- **LLM**：Qwen（DashScope OpenAI 兼容接口）
- **搜索**：Tavily Search API

## 演示

在线体验：http://124.223.209.150:8123/app/

[![演示视频](./cache/demo-poster.jpg)](./cache/1.mp4)

> GitHub 会过滤 README 中的 `<video>` 标签，请点击上方缩略图或[直接打开视频](./cache/1.mp4)观看。

<video controls width="720">
  <source src="./cache/1.mp4" type="video/mp4">
  您的浏览器不支持 HTML5 视频，请<a href="./cache/1.mp4">点击下载观看</a>。
</video>
