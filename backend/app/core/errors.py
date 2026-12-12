"""Our own error types. Services raise these; main.py turns them into HTTP responses.

Keeping HTTP status codes here means services never need to know about HTTP.
"""


class AppError(Exception):
    status_code = 400

    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


class ConflictError(AppError):
    """The request clashes with existing data, e.g. a duplicate email."""

    status_code = 409
