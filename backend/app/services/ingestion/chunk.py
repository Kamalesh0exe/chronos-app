"""Utility dataclass representing a chunk of a document.

Each chunk has:
- a unique `id` (string, e.g., UUID)
- `text` – the raw chunk content
- `metadata` – arbitrary dict (filename, page, section, etc.)
- optional `embedding` – list of floats (populated after embedding generation)
"""

from dataclasses import dataclass
from typing import Any, Dict, List, Optional


@dataclass
class DocumentChunk:
    id: str
    text: str
    metadata: Dict[str, Any]
    embedding: Optional[List[float]] = None
