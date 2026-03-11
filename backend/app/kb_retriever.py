"""
KB Retriever — semantic search over the knowledge base using sentence-transformers.

On startup, all KB resource descriptions are embedded with all-MiniLM-L6-v2.
At query time, the user message is embedded and cosine similarity is computed
against all candidates filtered by intent stage. Only resources above a minimum
similarity threshold are returned — this prevents irrelevant citations.
"""

import json
import logging
import os
from pathlib import Path
from typing import Optional

import numpy as np
from sentence_transformers import SentenceTransformer

logger = logging.getLogger(__name__)

KB_INDEX_PATH = Path(__file__).parent.parent / "knowledge_base" / "kb_index.json"
EMBEDDINGS_CACHE_PATH = Path(__file__).parent.parent / "knowledge_base" / "embeddings_cache.json"

# Minimum cosine similarity to be considered a valid citation
MIN_SIMILARITY_THRESHOLD = 0.25

_model: SentenceTransformer | None = None
_kb_resources: list[dict] = []
_kb_embeddings: dict[str, list[float]] = {}  # resource_id -> embedding


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        logger.info("Loading sentence-transformers model...")
        _model = SentenceTransformer("all-MiniLM-L6-v2")
        logger.info("Model loaded.")
    return _model


def load_kb() -> None:
    """Load KB index and pre-compute embeddings (with cache)."""
    global _kb_resources, _kb_embeddings

    with open(KB_INDEX_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    _kb_resources = data["resources"]

    # Try to load embeddings from cache
    if EMBEDDINGS_CACHE_PATH.exists():
        with open(EMBEDDINGS_CACHE_PATH, "r") as f:
            cached = json.load(f)
        # Only use cache if all resource IDs match
        cached_ids = set(cached.keys())
        current_ids = {r["id"] for r in _kb_resources}
        if cached_ids == current_ids:
            _kb_embeddings = cached
            logger.info(f"Loaded {len(_kb_embeddings)} KB embeddings from cache.")
            return

    # Compute fresh embeddings
    logger.info("Computing KB embeddings...")
    model = _get_model()

    for resource in _kb_resources:
        # Embed title + description for richer semantic coverage
        text_to_embed = f"{resource['title']}. {resource['description']}"
        embedding = model.encode(text_to_embed, normalize_embeddings=True)
        _kb_embeddings[resource["id"]] = embedding.tolist()

    # Save cache
    EMBEDDINGS_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(EMBEDDINGS_CACHE_PATH, "w") as f:
        json.dump(_kb_embeddings, f)

    logger.info(f"Computed and cached {len(_kb_embeddings)} KB embeddings.")


def retrieve_resource(
    intent_state: str,
    user_message: str,
    already_recommended: list[str],
) -> Optional[dict]:
    """
    Returns the single best KB resource for the current intent state and message.

    Args:
        intent_state: Current buyer intent state
        user_message: The latest user message (used for semantic matching)
        already_recommended: List of KB resource IDs already shown in this session

    Returns:
        KB resource dict enriched with 'similarity' score, or None if no good match
    """
    if not _kb_resources or not _kb_embeddings:
        logger.warning("KB not loaded. Call load_kb() first.")
        return None

    model = _get_model()

    # Embed the user's message
    query_embedding = model.encode(user_message, normalize_embeddings=True)

    # Filter candidates by intent stage and not-already-recommended
    candidates = [
        r for r in _kb_resources
        if intent_state in r["target_stages"]
        and r["id"] not in already_recommended
    ]

    if not candidates:
        # Widen search: try all stages (fallback)
        candidates = [
            r for r in _kb_resources
            if r["id"] not in already_recommended
        ]

    if not candidates:
        return None

    # Score by cosine similarity (embeddings are already normalized)
    best_resource = None
    best_similarity = -1.0

    for resource in candidates:
        if resource["id"] not in _kb_embeddings:
            continue
        kb_embedding = np.array(_kb_embeddings[resource["id"]])
        similarity = float(np.dot(query_embedding, kb_embedding))

        if similarity > best_similarity:
            best_similarity = similarity
            best_resource = resource

    if best_resource is None or best_similarity < MIN_SIMILARITY_THRESHOLD:
        logger.info(f"No KB match above threshold. Best similarity: {best_similarity:.3f}")
        return None

    result = dict(best_resource)
    result["similarity"] = round(best_similarity, 4)
    logger.info(f"KB match: {result['id']} ({result['title']}) similarity={best_similarity:.3f}")
    return result
