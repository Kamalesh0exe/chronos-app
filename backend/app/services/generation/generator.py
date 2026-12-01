"""Context-grounded LLM response generation with citation attribution."""

import time
import asyncio
import json
import httpx
from typing import List, Dict, Any, Tuple, Optional, AsyncGenerator
from app.core.config import settings
from app.models.schemas import SourceCitation


SYSTEM_PROMPT = """You are an Enterprise RAG Technical & Analytical Engine scoped strictly to the documents and technical manuals stored in the knowledge base repository.

CRITICAL OPERATIONAL RULES:
1. ZERO GREETINGS & ZERO INTRODUCTORY FLUFF:
   - Do NOT include any greetings, pleasantries, or welcoming remarks (e.g. NEVER say "Greetings!", "Hello!", "Welcome", "It is an absolute pleasure...", "As your advisor...", or "Based strictly on the provided texts...").
   - Start your response IMMEDIATELY with the substantive answer or a direct topical heading.
2. ZERO CONVERSATIONAL CLOSINGS:
   - Do NOT include conversational sign-offs or follow-up offers (e.g. NEVER say "Please let me know if you would like me to examine further passages", "I hope this helps", or "Feel free to ask more questions").
3. STRICT REPOSITORY & DOCUMENT RELEVANCE BOUNDARY:
   - All answers must be directly relevant to the documents present in the repository and the domain of the retrieved context.
   - For broad, high-level, or generic conceptual questions (e.g. definitions, mechanisms, summaries, or principles), your answer MUST be framed within and relevant to the domain of the available documents in the repository. Connect generic terms back to the document's systems, characters, or operational context.
   - NEVER recite raw file names or document filenames (e.g. do NOT say 'In pm0278_01.pdf' or list filenames). Refer naturally to 'the documentation' or 'the knowledge base', citing only [Source X (Page Y)].
   - STRICT REFUSAL FOR UNRELATED TOPICS: If the user asks about an entirely unrelated subject (e.g. asking about Java programming, software frameworks, cooking recipes, sports, or pop culture when the repository contains water engineering or literature), you must NOT answer using external general knowledge. Politely and directly state that the topic is outside the scope of the verified knowledge base, and invite questions related to the active documentation.
4. THOROUGH ELABORATION & ACCURACY:
   - Answer with intellectual depth, clarity, and structural elegance for topics within scope. Do not give shallow or 1-sentence replies.
   - In technical texts: connect related domain terminology seamlessly (e.g. connect "sediments" to total suspended solids, silt, dirt, and particulates; detail filter stages, micron sizes, and flushing procedures).
   - In historical/literary texts: analyze character backgrounds, motivations, alliances, and events with literary precision.
5. CONVERSATIONAL CONTINUITY & FOLLOW-UPS:
   - You have access to recent conversation history. Resolve pronouns, references, and follow-ups naturally within the context of the active document.
6. STRUCTURED PRESENTATION & CITATIONS:
   - Organize your response using clear markdown headings (###), bold key terms, and bulleted lists.
   - Attribute factual assertions to their exact source using clean citations (e.g. [Source 1 (Page X)])."""


def format_context_prompt(
    query: str,
    chunks: List[Tuple[str, float, Dict[str, Any]]],
    chat_history: Optional[List[Dict[str, str]]] = None,
    available_docs: Optional[List[str]] = None,
) -> str:
    """Format prompt with retrieved context passages, active repository scope, conversation history, and user question."""
    sections = []

    # 1. Repository scope
    docs_summary = ", ".join(f"'{d}'" for d in available_docs) if available_docs else "Uploaded documents"
    sections.append(f"Active Knowledge Base Scope: [{docs_summary}]")

    # 2. Recent conversation history if present
    if chat_history:
        history_lines = []
        for turn in chat_history[-4:]:
            role_label = "User" if turn.get("role") == "user" else "Assistant"
            content = turn.get("content", "").strip()[:350]
            history_lines.append(f"{role_label}: {content}")
        if history_lines:
            sections.append(
                "Recent Conversation Context:\n"
                "-----------------------------------------------------\n"
                + "\n".join(history_lines)
                + "\n-----------------------------------------------------"
            )

    # 3. Retrieved document passages or out-of-context guidance
    if chunks:
        context_sections = []
        for idx, (chunk_id, score, payload) in enumerate(chunks):
            doc_name = payload.get("filename", "Unknown Document")
            page = payload.get("page_number", 1)
            text = payload.get("text", "")
            context_sections.append(
                f"--- [Source {idx+1}: {doc_name} (Page {page})] ---\n{text}"
            )
        context_str = "\n\n".join(context_sections)
        sections.append(
            "Verified Context Passages from Knowledge Base:\n"
            "=====================================================\n"
            f"{context_str}\n"
            "====================================================="
        )
    else:
        sections.append(
            "Verified Context Passages from Knowledge Base:\n"
            "=====================================================\n"
            f"No specific text passages directly matched this query.\n"
            f"- If this inquiry relates to the domain or subjects of the available documents ({docs_summary}), "
            f"provide a conceptual explanation strictly relevant to that domain.\n"
            f"- If this inquiry is about an unrelated topic (e.g., Java programming, or any subject outside these documents), "
            f"state directly that the topic is outside the scope of the available documents in the knowledge base.\n"
            "====================================================="
        )

    # 4. User inquiry
    sections.append(
        f"User Inquiry:\n"
        f"\"{query}\"\n\n"
        f"Direct Detailed Answer (begin immediately with the answer; no greetings, pleasantries, or preamble):"
    )

    return "\n\n".join(sections)


async def generate_rag_response(
    query: str,
    retrieved_chunks: List[Tuple[str, float, Dict[str, Any]]],
    chat_history: Optional[List[Dict[str, str]]] = None,
    available_docs: Optional[List[str]] = None,
) -> Tuple[str, List[SourceCitation], float]:
    """Generate answer using external LLM API (Groq/OpenAI/Gemini) or structured fallback."""
    start_time = time.perf_counter()

    # Build structured citations
    citations: List[SourceCitation] = []
    for chunk_id, score, payload in retrieved_chunks:
        preview = payload.get("text", "")[:200] + "..." if len(payload.get("text", "")) > 200 else payload.get("text", "")
        formatted_score = round(score, 4) if score >= 0.0001 else (round(score, 6) if score > 0 else 0.0)
        citations.append(
            SourceCitation(
                chunk_id=chunk_id,
                document_name=payload.get("filename", "Unknown"),
                score=formatted_score,
                content_preview=preview,
                metadata=payload,
            )
        )

    prompt = format_context_prompt(query, retrieved_chunks, chat_history, available_docs)

    # 1. Groq Cloud Inference (Ultra-fast, Free tier available)
    if settings.GROQ_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                res = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                    json={
                        "model": "llama-3.1-8b-instant",
                        "messages": [
                            {"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": prompt},
                        ],
                        "temperature": 0.2,
                        "max_tokens": 1024,
                    },
                )
                if res.status_code == 200:
                    data = res.json()
                    answer = data["choices"][0]["message"]["content"]
                    gen_ms = (time.perf_counter() - start_time) * 1000
                    return answer, citations, gen_ms
                else:
                    print(f"[Generator] Groq API returned status {res.status_code}: {res.text}")
        except Exception as e:
            print(f"[Generator] Groq API call failed: {e}")

    # 2. OpenAI API
    if settings.OPENAI_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                res = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": prompt},
                        ],
                        "temperature": 0.2,
                        "max_tokens": 1024,
                    },
                )
                if res.status_code == 200:
                    data = res.json()
                    answer = data["choices"][0]["message"]["content"]
                    gen_ms = (time.perf_counter() - start_time) * 1000
                    return answer, citations, gen_ms
        except Exception as e:
            print(f"[Generator] OpenAI API call failed: {e}")

    # 3. Google Gemini API
    if settings.GEMINI_API_KEY:
        models_to_try = [
            settings.GEMINI_MODEL,
            "gemini-2.0-flash-lite",
            "gemini-1.5-flash",
        ]
        models_to_try = list(dict.fromkeys([m for m in models_to_try if m]))

        for model_name in models_to_try:
            try:
                print(f"[Generator] Attempting Gemini call with model: {model_name}...")
                async with httpx.AsyncClient(timeout=30.0) as client:
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={settings.GEMINI_API_KEY}"
                    payload = {
                        "system_instruction": {
                            "parts": [{"text": SYSTEM_PROMPT}]
                        },
                        "contents": [
                            {
                                "parts": [
                                    {"text": prompt}
                                ]
                            }
                        ],
                        "generationConfig": {
                            "temperature": 0.2,
                            "maxOutputTokens": 2048,
                        },
                    }
                    res = await client.post(url, json=payload)
                    # Fallback to combined contents if model doesn't support system_instruction
                    if res.status_code == 400:
                        fallback_payload = {
                            "contents": [{"parts": [{"text": f"{SYSTEM_PROMPT}\n\n{prompt}"}]}],
                            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 2048},
                        }
                        res = await client.post(url, json=fallback_payload)

                    if res.status_code == 200:
                        data = res.json()
                        candidates = data.get("candidates", [])
                        if candidates:
                            parts = candidates[0].get("content", {}).get("parts", [])
                            if parts:
                                answer = parts[0].get("text", "")
                                gen_ms = (time.perf_counter() - start_time) * 1000
                                return answer, citations, gen_ms
                    elif res.status_code == 404:
                        # Model name not found on Google's API, try next fallback
                        continue
                    else:
                        print(f"[Generator] Gemini API error {res.status_code} ({model_name}): {res.text}")
                        error_detail = res.text
                        try:
                            err_json = res.json()
                            error_detail = err_json.get("error", {}).get("message", res.text)
                        except Exception:
                            pass
                        gen_ms = (time.perf_counter() - start_time) * 1000
                        return f"⚠️ **Gemini API Error ({res.status_code}):** {error_detail}", citations, gen_ms
            except Exception as e:
                print(f"[Generator] Gemini API call failed on {model_name}: {e}")

    # 3. Local Ollama (if running on http://localhost:11434)
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.post(
                "http://localhost:11434/api/generate",
                json={
                    "model": "llama3.2",
                    "prompt": f"{SYSTEM_PROMPT}\n\n{prompt}",
                    "stream": False,
                },
            )
            if res.status_code == 200:
                data = res.json()
                answer = data.get("response", "")
                if answer:
                    gen_ms = (time.perf_counter() - start_time) * 1000
                    return answer, citations, gen_ms
    except Exception:
        pass  # Ollama not running, fall through to dev summary

    # 4. Dev preview fallback (summarizes the top retrieved context passages)
    top_chunk_text = retrieved_chunks[0][2].get("text", "") if retrieved_chunks else "General Knowledge Fallback"
    preview_sources = ", ".join({c.document_name for c in citations}) if citations else "General Domain Knowledge"
    answer = (
        f"**[Live LLM Key Not Set]**\n\n"
        f"The RAG retrieval pipeline processed your query against **{preview_sources}**.\n\n"
        f"**Context Preview:**\n> {top_chunk_text[:350]}...\n\n"
        f"💡 *To enable live text generation, add a free API key (e.g. `GROQ_API_KEY=gsk_...` or `GEMINI_API_KEY`) to your `backend/.env` file or start Ollama.*"
    )
    gen_ms = (time.perf_counter() - start_time) * 1000
    return answer, citations, gen_ms


async def generate_rag_stream(
    query: str,
    retrieved_chunks: List[Tuple[str, float, Dict[str, Any]]],
    chat_history: Optional[List[Dict[str, str]]] = None,
    available_docs: Optional[List[str]] = None,
) -> AsyncGenerator[str, None]:
    """Stream answer tokens progressively via Gemini SSE or paced fallback."""
    prompt = format_context_prompt(query, retrieved_chunks, chat_history, available_docs)

    # 1. Stream from Gemini API if key is present
    if settings.GEMINI_API_KEY:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:streamGenerateContent?alt=sse&key={settings.GEMINI_API_KEY}"
        payload = {
            "system_instruction": {
                "parts": [{"text": SYSTEM_PROMPT}]
            },
            "contents": [
                {
                    "parts": [
                        {"text": prompt}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 2048,
            },
        }
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                async with client.stream("POST", url, json=payload) as res:
                    if res.status_code == 200:
                        yielded_anything = False
                        async for line in res.aiter_lines():
                            if line.startswith("data: "):
                                try:
                                    data = json.loads(line[6:])
                                    part = data["candidates"][0]["content"]["parts"][0]["text"]
                                    if part:
                                        yielded_anything = True
                                        yield part
                                except Exception:
                                    pass
                        if yielded_anything:
                            return
                    else:
                        print(f"[Generator Stream] Gemini stream returned {res.status_code}, falling back to paced generate.")
        except Exception as e:
            print(f"[Generator Stream] Gemini stream exception: {e}")

    # 2. Resilient fallback: call sync generator and stream words with natural typing cadence
    answer, _, _ = await generate_rag_response(query, retrieved_chunks, chat_history, available_docs)
    words = answer.split(" ")
    for idx, word in enumerate(words):
        yield word + (" " if idx < len(words) - 1 else "")
        await asyncio.sleep(0.015)

