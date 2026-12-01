"""Query condensation and coreference resolution service for multi-turn follow-ups."""

import re
import httpx
from typing import List, Dict
from app.core.config import settings

FOLLOWUP_PATTERNS = [
    r"\b(tell me more|elaborate|explain further|summarize|continue|what else)\b",
    r"\b(why did (she|he|they|it))\b",
    r"\b(what about (her|him|them|it|this|that))\b",
    r"\b(how (does|did) (she|he|they|it|that|this))\b",
    r"\b(who (is|was) (she|he|they|this|that))\b",
    r"\b(where (is|was|did) (she|he|they|it|this|that))\b",
    r"\b(what happened (next|then|after))\b",
    r"\b(and then\??|next\??|after that\??)\b",
]

COREFERENCE_TOKENS = {
    "she", "her", "he", "him", "his", "they", "them", "their",
    "it", "its", "this", "that", "these", "those", "former", "latter",
    "earlier", "previous", "again", "mentioned", "above", "second", "third"
}


def is_followup_query(query: str) -> bool:
    """Check if query contains pronouns, coreferences, or ellipsis needing condensation."""
    q = query.strip().lower()
    tokens = set(re.findall(r"\b[a-z]+\b", q))
    if len(tokens) <= 2:
        return True
    for pat in FOLLOWUP_PATTERNS:
        if re.search(pat, q):
            return True
    return bool(tokens & COREFERENCE_TOKENS)


async def condense_follow_up_query(query: str, chat_history: List[Dict[str, str]]) -> str:
    """Rewrite follow-up question into an independent, standalone search query using chat history.
    
    If query is already standalone or no chat history exists, returns query unchanged.
    """
    if not chat_history or not query.strip():
        return query

    # Only invoke LLM condensation when query actually refers to previous conversation
    if not is_followup_query(query):
        return query

    # Format the last 2-3 conversation turns
    recent_turns = chat_history[-4:]
    history_snippets = []
    for turn in recent_turns:
        role_label = "User" if turn.get("role") == "user" else "Assistant"
        content_preview = turn.get("content", "").strip()[:200]
        history_snippets.append(f"{role_label}: {content_preview}")
    history_str = "\n".join(history_snippets)

    condense_prompt = (
        "You are a search query optimizer. Given the following conversation history and a follow-up question, "
        "rephrase the follow-up question into a single, standalone search query that preserves all specific entities, "
        "names, and subjects referenced by pronouns (such as he, she, it, they, that, this).\n\n"
        "Rules:\n"
        "1. Output ONLY the rewritten search query.\n"
        "2. Do NOT answer the question.\n"
        "3. Do NOT add any preamble, conversational filler, or quotes.\n"
        "4. If the question is already fully self-contained, output it unchanged.\n\n"
        f"Conversation History:\n{history_str}\n\n"
        f"Follow-up Question: {query}\n\n"
        "Standalone Search Query:"
    )

    # 1. Gemini API (fast-path ~120-200ms)
    if settings.GEMINI_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent?key={settings.GEMINI_API_KEY}"
                payload = {
                    "contents": [{"parts": [{"text": condense_prompt}]}],
                    "generationConfig": {
                        "temperature": 0.0,
                        "maxOutputTokens": 60,
                    },
                }
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    cands = data.get("candidates", [])
                    if cands:
                        parts = cands[0].get("content", {}).get("parts", [])
                        if parts:
                            rewritten = parts[0].get("text", "").strip()
                            rewritten = re.sub(r'^["\']|["\']$', '', rewritten).strip()
                            if rewritten and len(rewritten) > 3:
                                print(f"[Query Condenser] Rewrote '{query}' -> '{rewritten}'")
                                return rewritten
        except Exception as e:
            print(f"[Query Condenser] Gemini call skipped ({e}), using raw query.")

    # 2. Groq fallback
    if settings.GROQ_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                res = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                    json={
                        "model": "llama-3.1-8b-instant",
                        "messages": [{"role": "user", "content": condense_prompt}],
                        "temperature": 0.0,
                        "max_tokens": 60,
                    },
                )
                if res.status_code == 200:
                    data = res.json()
                    rewritten = data["choices"][0]["message"]["content"].strip()
                    rewritten = re.sub(r'^["\']|["\']$', '', rewritten).strip()
                    if rewritten and len(rewritten) > 3:
                        print(f"[Query Condenser] Groq rewrote '{query}' -> '{rewritten}'")
                        return rewritten
        except Exception as e:
            print(f"[Query Condenser] Groq call skipped ({e})")

    return query
