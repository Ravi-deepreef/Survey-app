from fastapi import APIRouter

from app.main import app, discover_routers


def test_discovers_every_router_module():
    names = {name for name, _ in discover_routers()}
    assert "health" in names
    assert all(isinstance(r, APIRouter) for _, r in discover_routers())


def test_all_routes_live_under_api_prefix():
    paths = list(app.openapi()["paths"])
    assert paths, "expected at least one API route"
    assert all(p.startswith("/api/") for p in paths)
