"""Bounded provider interface for public research tasks and local evaluation."""

import json
import os
import re
from dataclasses import dataclass
from http.client import HTTPException
from time import perf_counter
from typing import Protocol
from urllib.error import URLError
from urllib.request import ProxyHandler, Request, build_opener

from .pipeline import RejectRedirect

MAX_BYTES = 512 * 1024
MAX_PROMPT = 8000


class InferenceUnavailable(RuntimeError):
    pass


@dataclass(frozen=True)
class InferenceResult:
    content: str
    model: str
    elapsed_seconds: float
    input_tokens: int | None
    output_tokens: int | None


class Provider(Protocol):
    def complete(self, policy: str, prompt: str) -> InferenceResult: ...


def messages(policy, prompt):
    if not policy or not prompt or len(policy) + len(prompt) > MAX_PROMPT:
        raise ValueError("inference requires a bounded system policy and prompt")
    return [{"role": "system", "content": policy}, {"role": "user", "content": prompt}]


def exchange(url, payload, *, authorization=None, local=False):
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if authorization:
        headers["Authorization"] = "Bearer " + authorization
    request = Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
    opener = build_opener(ProxyHandler({}) if local else ProxyHandler(), RejectRedirect())
    try:
        with opener.open(request, timeout=45) as response:
            data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise InferenceUnavailable("inference response exceeded byte budget")
        result = json.loads(data)
        if not isinstance(result, dict):
            raise InferenceUnavailable("inference returned an invalid document")
        return result
    except (URLError, HTTPException, TimeoutError, UnicodeError, ValueError) as error:
        raise InferenceUnavailable("inference request failed") from error


class Ollama:
    def __init__(self, model="qwen3:0.6b", *, port=11434):
        if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,95}", model) or not 1 <= port <= 65535:
            raise ValueError("invalid model name or loopback port")
        self.model = model
        self.port = port

    def complete(self, policy, prompt):
        start = perf_counter()
        result = exchange(f"http://127.0.0.1:{self.port}/api/chat", {
            "model": self.model, "messages": messages(policy, prompt), "stream": False, "think": False,
            "options": {"num_predict": 128, "num_ctx": 2048, "temperature": 0, "seed": 42},
        }, local=True)
        message = result.get("message")
        content = message.get("content") if isinstance(message, dict) else None
        if not result.get("done") or not isinstance(content, str) or not content.strip():
            raise InferenceUnavailable("local model returned no completed answer")
        return InferenceResult(content, self.model, perf_counter() - start,
                               result.get("prompt_eval_count"), result.get("eval_count"))


class WorkersAI:
    """Adapter for explicitly public inference on an independently verified Free account."""

    def __init__(self, account_id, token, model):
        if not re.fullmatch(r"[0-9a-f]{32}", account_id) or not token or not re.fullmatch(
                r"@cf/[a-z0-9_.-]+/[a-z0-9_.-]+", model):
            raise ValueError("invalid Workers AI account or model settings")
        self.account_id, self.token, self.model = account_id, token, model

    @classmethod
    def from_environment(cls, model):
        if os.environ.get("IRAN_EKAI_WORKERS_AI_PUBLIC_FREE_ONLY") != "confirmed":
            raise ValueError("verify Free account and model availability before enabling Workers AI")
        return cls(os.environ.get("CLOUDFLARE_ACCOUNT_ID", ""),
                   os.environ.get("CLOUDFLARE_AI_TOKEN", ""), model)

    def complete(self, policy, prompt):
        start = perf_counter()
        result = exchange(f"https://api.cloudflare.com/client/v4/accounts/{self.account_id}/ai/run/{self.model}",
                          {"messages": messages(policy, prompt), "max_tokens": 512,
                           "reasoning_effort": "low", "stream": False, "store": False}, authorization=self.token)
        payload = result.get("result")
        if not result.get("success") or not isinstance(payload, dict):
            raise InferenceUnavailable("Workers AI response is unavailable")
        content = payload.get("response")
        choices = payload.get("choices")
        if isinstance(choices, list) and choices and isinstance(choices[0], dict):
            message = choices[0].get("message")
            if isinstance(message, dict):
                content = message.get("content")
        if not isinstance(content, str) or not content.strip():
            raise InferenceUnavailable("Workers AI returned no completed answer")
        usage = payload.get("usage") or {}
        return InferenceResult(content, self.model, perf_counter() - start,
                               usage.get("prompt_tokens"), usage.get("completion_tokens"))
