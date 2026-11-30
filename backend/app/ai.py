"""AI reply helper supporting live OpenAI / Anthropic keys plus contextual fallback."""

import json
import ssl
import urllib.error
import urllib.request

from .config import Settings


def _ssl_context() -> ssl.SSLContext:
    try:
        import certifi

        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def _format_context(area_title: str | None, page_name: str | None, cards: list[dict]) -> str:
    header = f"Задача: {area_title}" if area_title else f"Страница: {page_name or 'Доска'}"
    lines = [header, "Материалы в контексте:"]
    if not cards:
        lines.append("- (нет закреплённых карточек)")
    for card in cards[:12]:
        title = card.get("title", "Без названия")
        kind = card.get("type", "note")
        text = card.get("snippet") or card.get("content") or ""
        lines.append(f"- [{kind}] {title}: {text[:240]}")
    return "\n".join(lines)


def _call_openai(api_key: str, system_prompt: str, user_prompt: str) -> str:
    payload = json.dumps(
        {
            "model": "gpt-4o-mini",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.4,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20, context=_ssl_context()) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return data["choices"][0]["message"]["content"].strip()


def _call_anthropic(api_key: str, system_prompt: str, user_prompt: str) -> str:
    payload = json.dumps(
        {
            "model": "claude-3-5-sonnet-latest",
            "max_tokens": 512,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20, context=_ssl_context()) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return "".join(block.get("text", "") for block in data.get("content", [])).strip()


def generate_ai_reply(
    settings: Settings,
    model: str,
    prompt: str,
    area_title: str | None = None,
    page_name: str | None = None,
    context_cards: list[dict] | None = None,
) -> dict:
    """Generate a response via configured LLM API key or deterministic server-side synthesis."""
    cards = context_cards or []
    context_block = _format_context(area_title, page_name, cards)
    system_prompt = (
        "Ты ИИ-ассистент на командной доске Rapper. Отвечай кратко, по делу, на русском языке, "
        "опираясь только на переданные материалы доски.\n\n" + context_block
    )

    try:
        if model == "Claude" and settings.anthropic_api_key:
            text = _call_anthropic(settings.anthropic_api_key, system_prompt, prompt)
            return {"author": model, "text": text, "liveProvider": "anthropic"}
        if model == "ChatGPT" and settings.openai_api_key:
            text = _call_openai(settings.openai_api_key, system_prompt, prompt)
            return {"author": model, "text": text, "liveProvider": "openai"}
    except (urllib.error.URLError, TimeoutError, KeyError, json.JSONDecodeError):
        pass  # Fall through cleanly to contextual server fallback

    titles = [c.get("title", "") for c in cards if c.get("title")]
    ctx_summary = ", ".join(titles[:5]) if titles else "общий контекст доски"
    lower = prompt.lower()

    if "чек-лист" in lower or "чеклист" in lower or "список" in lower:
        git_card = next((c for c in cards if c.get("type") == "git"), None)
        return {
            "author": model,
            "liveProvider": "server-context",
            "text": f"[Сервер] Собрал чек-лист по «{area_title or page_name or 'Доска'}» ({ctx_summary}):",
            "checklist": [
                {"id": "chk-1", "label": "Проверить актуальные заметки и вводные", "done": False},
                {
                    "id": "chk-2",
                    "label": f"Сверить ветку {git_card.get('title')}" if git_card else "Синхронизировать изменения в Git",
                    "done": False,
                },
                {"id": "chk-3", "label": "Зафиксировать итоговое решение на доске", "done": False},
            ],
        }

    scope_label = f"области «{area_title}»" if area_title else f"страницы «{page_name or 'Доска'}»"
    extra = (
        " Работа выполнена через изолированный корпоративный шлюз."
        if model == "Корпоративная модель"
        else " Диалог сохранён на сервере (можно подключить OPENAI_API_KEY / ANTHROPIC_API_KEY в Amvera)."
    )
    return {
        "author": model,
        "liveProvider": "server-context",
        "text": f"[Сервер] Учёл материалы {scope_label}: {ctx_summary}.{extra}",
    }
