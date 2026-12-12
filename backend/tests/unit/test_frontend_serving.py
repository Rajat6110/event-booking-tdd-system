"""The backend can serve the built React app, so one service hosts both."""

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.frontend import mount_frontend


@pytest.fixture
def dist(tmp_path):
    """A tiny stand-in for frontend/dist after `npm run build`."""
    (tmp_path / "index.html").write_text("<!doctype html><title>Stub</title>")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("console.log('app')")
    (tmp_path / "images").mkdir()
    (tmp_path / "images" / "concert-1.webp").write_bytes(b"RIFF....WEBP")
    (tmp_path.parent / "secret.txt").write_text("do not serve")
    return tmp_path


@pytest.fixture
def client(dist):
    app = FastAPI()
    api = APIRouter(prefix="/api")

    @api.get("/health")
    def health():
        return {"status": "ok"}

    app.include_router(api)
    mount_frontend(app, dist)
    return TestClient(app)


def test_root_serves_the_app(client):
    response = client.get("/")

    assert response.status_code == 200
    assert "<title>Stub</title>" in response.text


def test_client_side_routes_get_the_app_so_a_refresh_works(client):
    for path in ["/events/7", "/bookings", "/admin", "/login"]:
        response = client.get(path)
        assert response.status_code == 200
        assert "<title>Stub</title>" in response.text


def test_built_files_are_served_as_themselves(client):
    script = client.get("/assets/app.js")
    image = client.get("/images/concert-1.webp")

    assert script.text == "console.log('app')"
    assert "javascript" in script.headers["content-type"]
    assert image.content == b"RIFF....WEBP"


def test_api_routes_still_win(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_unknown_api_paths_stay_json_404s(client):
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_files_outside_the_build_folder_are_never_served(client):
    for path in ["/../secret.txt", "/%2e%2e/secret.txt", "/images/%2e%2e/%2e%2e/secret.txt"]:
        assert "do not serve" not in client.get(path).text


def test_serving_the_frontend_is_off_unless_configured():
    assert Settings(jwt_secret_key="x" * 32).frontend_dist is None
