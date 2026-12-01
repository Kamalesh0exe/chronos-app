"""Document loaders for PDF, Markdown, and plain text files."""

import io
import logging
from pathlib import Path
from typing import List, Tuple

# Silence non-critical font decoding warnings from pypdf
logging.getLogger("pypdf._cmap").setLevel(logging.ERROR)
logging.getLogger("pypdf").setLevel(logging.ERROR)


def load_file_content(content: bytes, filename: str) -> List[Tuple[str, int]]:
    """Extract text from raw file bytes.
    
    Returns a list of (text_content, page_number) tuples.
    For non-paginated files (TXT, MD), page_number is 1.
    """
    ext = Path(filename).suffix.lower()

    if ext == ".pdf":
        return _load_pdf(content)
    elif ext in [".md", ".markdown", ".txt"]:
        return _load_text(content)
    else:
        # Fallback to UTF-8 text decoding
        return _load_text(content)


def _load_pdf(content: bytes) -> List[Tuple[str, int]]:
    """Extract text page by page from PDF bytes."""
    pages: List[Tuple[str, int]] = []
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(content))
        for idx, page in enumerate(reader.pages):
            text = page.extract_text() or ""
            if text.strip():
                pages.append((text.strip(), idx + 1))
    except ImportError:
        # Fallback if pypdf is not installed
        raw_text = content.decode("utf-8", errors="ignore")
        if raw_text.strip():
            pages.append((raw_text.strip(), 1))
    return pages


def _load_text(content: bytes) -> List[Tuple[str, int]]:
    """Decode text file content."""
    text = content.decode("utf-8", errors="ignore")
    if text.strip():
        return [(text.strip(), 1)]
    return []

