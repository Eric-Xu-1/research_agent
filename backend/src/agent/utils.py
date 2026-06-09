from typing import Any, Dict, List
from urllib.parse import urlparse

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage


def get_research_topic(messages: List[AnyMessage]) -> str:
    """Get the research topic from the messages."""
    if len(messages) == 1:
        research_topic = messages[-1].content
    else:
        research_topic = ""
        for message in messages:
            if isinstance(message, HumanMessage):
                research_topic += f"User: {message.content}\n"
            elif isinstance(message, AIMessage):
                research_topic += f"Assistant: {message.content}\n"
    return research_topic


def extract_source_label(title: str, url: str) -> str:
    """Derive a short citation label from a page title or URL."""
    if url:
        domain = urlparse(url).netloc
        if domain.startswith("www."):
            domain = domain[4:]
        if domain:
            return domain.split(".")[0].lower()
    if title:
        return title.split(".")[0].split()[0].lower()
    return "source"


def prepare_tavily_sources(
    results: List[Dict[str, Any]], query_id: int
) -> tuple[List[Dict[str, str]], str]:
    """Build citation metadata and a prompt-friendly context block from Tavily results."""
    sources: List[Dict[str, str]] = []
    context_parts: List[str] = []

    for idx, result in enumerate(results):
        title = result.get("title", "Source")
        url = result.get("url", "")
        content = result.get("content", "")
        label = extract_source_label(title, url)
        short_url = f"https://cite.local/{query_id}-{idx}"

        sources.append(
            {
                "label": label,
                "short_url": short_url,
                "value": url,
                "title": title,
            }
        )
        context_parts.append(
            f"[{label}]({short_url})\n"
            f"Title: {title}\n"
            f"URL: {url}\n"
            f"Content: {content[:800]}"
        )

    return sources, "\n\n---\n\n".join(context_parts)
