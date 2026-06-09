import os

from dotenv import load_dotenv
from langchain_openai import ChatOpenAI

# Ensure backend/.env is loaded before reading API credentials.
load_dotenv()


def create_qwen_llm(
    model: str, temperature: float = 1.0, max_retries: int = 2
) -> ChatOpenAI:
    """Create a Qwen chat model via DashScope OpenAI-compatible API."""
    api_key = os.getenv("DASHSCOPE_API_KEY")
    if not api_key:
        raise ValueError("DASHSCOPE_API_KEY is not set")

    base_url = os.getenv(
        "DASHSCOPE_BASE_URL",
        "https://dashscope.aliyuncs.com/compatible-mode/v1",
    )

    return ChatOpenAI(
        model=model,
        temperature=temperature,
        max_retries=max_retries,
        api_key=api_key,
        base_url=base_url,
    )
