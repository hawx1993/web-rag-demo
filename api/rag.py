from __future__ import annotations

import hashlib
import os
import textwrap
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import chromadb
from chromadb.api.models.Collection import Collection
from dotenv import load_dotenv
from openai import OpenAI

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")
DOCS_DIR = ROOT_DIR / "docs"
CHROMA_DIR = Path(__file__).resolve().parent / "chroma_db"
COLLECTION_NAME = "local_docs"
SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}


@dataclass(frozen=True)
class Chunk:
    id: str
    text: str
    metadata: dict[str, str | int]


def get_collection(reset: bool = False) -> Collection:
    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    if reset:
        try:
            client.delete_collection(COLLECTION_NAME)
        except Exception:
            pass
    return client.get_or_create_collection(name=COLLECTION_NAME)


def ingest_docs() -> dict[str, Any]:
    collection = get_collection(reset=True)
    chunks: list[Chunk] = []
    warnings: list[str] = []
    files = [path for path in sorted(DOCS_DIR.rglob("*")) if path.suffix.lower() in SUPPORTED_EXTENSIONS]

    for path in files:
        try:
            text = extract_text(path)
        except Exception as exc:
            warnings.append(f"{path.name}: {exc}")
            continue

        if not text.strip():
            warnings.append(f"{path.name}: 未提取到文本")
            continue

        chunks.extend(split_into_chunks(path, text))

    if chunks:
        collection.add(
            ids=[chunk.id for chunk in chunks],
            documents=[chunk.text for chunk in chunks],
            metadatas=[chunk.metadata for chunk in chunks],
        )

    return {
        "files": len(files),
        "chunks": len(chunks),
        "warnings": warnings,
    }


def extract_text(path: Path) -> str:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        from pypdf import PdfReader

        reader = PdfReader(str(path))
        return "\n".join(page.extract_text() or "" for page in reader.pages)

    if suffix == ".docx":
        from docx import Document

        document = Document(str(path))
        return "\n".join(paragraph.text for paragraph in document.paragraphs)

    if suffix in {".txt", ".md"}:
        return path.read_text(encoding="utf-8", errors="ignore")

    raise ValueError(f"不支持的文件类型: {suffix}")


def split_into_chunks(path: Path, text: str, chunk_size: int = 900, overlap: int = 150) -> list[Chunk]:
    cleaned = "\n".join(line.strip() for line in text.splitlines() if line.strip())
    chunks: list[Chunk] = []
    start = 0
    chunk_index = 0

    while start < len(cleaned):
        end = min(start + chunk_size, len(cleaned))
        chunk_text = cleaned[start:end].strip()
        if chunk_text:
            source = str(path.relative_to(ROOT_DIR))
            digest = hashlib.sha1(f"{source}:{chunk_index}:{chunk_text}".encode("utf-8")).hexdigest()
            chunks.append(
                Chunk(
                    id=digest,
                    text=chunk_text,
                    metadata={
                        "source": source,
                        "filename": path.name,
                        "chunk": chunk_index,
                    },
                )
            )
            chunk_index += 1
        if end == len(cleaned):
            break
        start = max(end - overlap, start + 1)

    return chunks


def retrieve(question: str, k: int = 5) -> list[dict[str, Any]]:
    collection = get_collection()
    if collection.count() == 0:
        return []

    result = collection.query(query_texts=[question], n_results=k)
    documents = result.get("documents", [[]])[0]
    metadatas = result.get("metadatas", [[]])[0]
    distances = result.get("distances", [[]])[0]

    contexts: list[dict[str, Any]] = []
    for index, document in enumerate(documents):
        contexts.append(
            {
                "content": document,
                "metadata": metadatas[index] if index < len(metadatas) else {},
                "distance": distances[index] if index < len(distances) else None,
            }
        )
    return contexts


def answer_question(question: str) -> dict[str, Any]:
    contexts = retrieve(question)
    if not contexts:
        return {
            "answer": "知识库还没有内容，请先点击“重建知识库”导入 docs 文件夹。",
            "sources": [],
        }

    client = OpenAI(api_key=get_deepseek_api_key(), base_url=get_deepseek_base_url())
    prompt_context = format_contexts(contexts)
    completion = client.chat.completions.create(
        model=os.getenv("DEEPSEEK_MODEL", "deepseek-chat"),
        messages=[
            {
                "role": "system",
                "content": "你是本地知识库问答助手。只能根据提供的资料回答；如果资料不足，请明确说明。回答用中文，尽量简洁，并引用来源文件名。",
            },
            {
                "role": "user",
                "content": f"资料:\n{prompt_context}\n\n问题: {question}",
            },
        ],
        temperature=0.2,
    )

    return {
        "answer": completion.choices[0].message.content or "未生成回答。",
        "sources": contexts,
    }


def format_contexts(contexts: list[dict[str, Any]]) -> str:
    parts = []
    for index, context in enumerate(contexts, start=1):
        metadata = context.get("metadata") or {}
        source = metadata.get("source", "未知来源")
        content = textwrap.shorten(context["content"].replace("\n", " "), width=1200, placeholder="...")
        parts.append(f"[{index}] {source}\n{content}")
    return "\n\n".join(parts)


def get_deepseek_api_key() -> str:
    api_key = os.getenv("DEEPSEEK_API_KEY")
    if not api_key:
        raise RuntimeError("缺少 DEEPSEEK_API_KEY 环境变量")
    return api_key


def get_deepseek_base_url() -> str:
    return os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
