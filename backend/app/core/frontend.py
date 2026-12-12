"""Serve the built React app from FastAPI, so one service hosts both.

Files that exist in the build folder (scripts, styles, images) are sent as
they are. Any other non-API path gets index.html, so React Router can handle
it and refreshing /events/7 works. Paths under /api never fall back.
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse


def mount_frontend(app: FastAPI, dist_dir: Path) -> None:
    root = Path(dist_dir).resolve()
    index = root / "index.html"

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404)
        candidate = (root / path).resolve()
        # Only files inside the build folder; "../" tricks fall back to the app.
        if candidate.is_file() and candidate.is_relative_to(root):
            return FileResponse(candidate)
        return FileResponse(index)
