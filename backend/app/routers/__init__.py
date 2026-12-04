"""API routers.

Auto-discovery: every module in this package that exposes a module-level
``router = APIRouter(...)`` is included by ``app.main`` under ``/api``.
Add a new file here; never edit ``main.py`` to register it. Modules whose
name starts with ``_`` are skipped.
"""
