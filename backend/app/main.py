"""Creates the FastAPI application."""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.auth.router import router as auth_router
from app.core.database import Base, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Create any missing tables when the server starts.
    Base.metadata.create_all(engine)
    yield


app = FastAPI(title="Event Ticket Booking API", lifespan=lifespan)
app.include_router(auth_router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
