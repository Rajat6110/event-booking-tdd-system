"""Creates the FastAPI application."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.auth.router import router as auth_router
from app.bookings.router import router as bookings_router
from app.core.config import settings
from app.core.database import Base, engine
from app.core.errors import AppError
from app.core.frontend import mount_frontend
from app.events.router import router as events_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Create any missing tables when the server starts.
    Base.metadata.create_all(engine)
    yield
    # Close pooled database connections when the server shuts down.
    engine.dispose()


app = FastAPI(title="Event Ticket Booking API", lifespan=lifespan)
app.include_router(auth_router)
app.include_router(events_router)
app.include_router(bookings_router)


@app.exception_handler(AppError)
async def handle_app_error(_request: Request, exc: AppError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


@app.get("/api/health")
def health():
    return {"status": "ok"}


# Registered last: its catch-all route must not shadow the API routes above.
if settings.frontend_dist:
    mount_frontend(app, Path(settings.frontend_dist))
