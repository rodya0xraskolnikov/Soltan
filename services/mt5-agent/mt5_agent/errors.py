from __future__ import annotations


class Mt5AgentError(RuntimeError):
    """An actionable, sanitized MT5 agent failure."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
