"""Basalt inference-engine status endpoint (fork feature).

Exposes the current state of the Basalt engine so the dashboard chat UI can
show which model is *actually loaded in the engine* — independently of which
model is selected in the playground or configured in the proxy.

Environment configuration:
    BASALT_STATUS_URL  Basalt base URL (required)
    BASALT_API_KEY     Optional; when set, /v1/status is preferred over /health
    BASALT_STATUS_TTL  Response cache TTL in seconds (default: 5)
"""

import os
import time
from typing import Any, Dict, Optional

import httpx
from fastapi import APIRouter

from litellm._logging import verbose_proxy_logger

router = APIRouter(tags=["basalt-status"])


def _basalt_base_url() -> str:
    """Basalt base URL from BASALT_STATUS_URL; empty string when unset."""
    return os.getenv("BASALT_STATUS_URL", "").strip().rstrip("/")


def _cache_ttl() -> float:
    try:
        return float(os.getenv("BASALT_STATUS_TTL", "5"))
    except ValueError:
        return 5.0


_cache: Dict[str, Any] = {"fetched_at": 0.0, "payload": None}


def _empty_payload() -> Dict[str, Any]:
    return {
        "model": None,
        "loaded": False,
        "loading": False,
        "asleep": False,
        "engine": None,
        "service": "basalt",
        "error": None,
    }


def _from_basalt(data: Dict[str, Any]) -> Dict[str, Any]:
    """Map a Basalt /v1/status or /health response onto the endpoint payload."""
    payload = _empty_payload()
    payload["model"] = data.get("model")
    payload["loaded"] = bool(data.get("loaded"))
    payload["loading"] = bool(data.get("loading"))
    payload["asleep"] = bool(data.get("asleep"))
    payload["engine"] = data.get("engine")
    payload["error"] = None
    return payload


@router.get("/basalt/status")
async def basalt_status() -> Dict[str, Any]:
    """Current Basalt engine state (loaded model, loading/sleeping flags).

    Never raises: fetch failures return the last cached snapshot (with an
    `error` note) so the UI can degrade gracefully.
    """
    now = time.monotonic()
    cached: Optional[Dict[str, Any]] = _cache["payload"]
    if cached is not None and now - _cache["fetched_at"] < _cache_ttl():
        return dict(cached)

    base = _basalt_base_url()
    if not base:
        return {**_empty_payload(), "error": "BASALT_STATUS_URL is not configured"}
    api_key = os.getenv("BASALT_API_KEY", "").strip()
    payload: Dict[str, Any] = _empty_payload()
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            if api_key:
                response = await client.get(f"{base}/v1/status", headers={"x-api-key": api_key})
                if response.status_code >= 400:
                    # Key missing/rotated — fall back to the unauthenticated health endpoint.
                    response = await client.get(f"{base}/health")
            else:
                response = await client.get(f"{base}/health")
            response.raise_for_status()
            payload = _from_basalt(response.json())
    except Exception as exc:
        verbose_proxy_logger.warning("basalt-status: fetch from %s failed: %s", base, exc)
        if cached is not None:
            stale = dict(cached)
            stale["error"] = str(exc)[:200]
            return stale
        payload["error"] = str(exc)[:200]
        return payload

    _cache["payload"] = dict(payload)
    _cache["fetched_at"] = now
    return payload
