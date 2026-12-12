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


class UnauthorizedError(AppError):
    """The caller is not logged in, or their login details are wrong."""

    status_code = 401


class ForbiddenError(AppError):
    """The caller is logged in but not allowed to do this."""

    status_code = 403


class NotFoundError(AppError):
    """The requested item does not exist."""

    status_code = 404
