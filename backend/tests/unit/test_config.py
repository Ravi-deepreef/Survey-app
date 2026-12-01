from app.config import Settings


def test_defaults_match_spec(monkeypatch):
    for key in ("ADMIN_USERNAME", "GEMINI_MODEL", "CORS_ORIGINS", "DATABASE_URL"):
        monkeypatch.delenv(key, raising=False)
    s = Settings(_env_file=None)
    assert s.admin_username == "admin@survey.app"
    assert s.gemini_model == "gemini-3.5-flash-lite"
    assert s.database_url == "sqlite:///./survey.db"
    assert s.cors_origin_list == ["http://localhost:5173"]


def test_cors_origins_are_comma_separated(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "http://a.test, http://b.test")
    assert Settings(_env_file=None).cors_origin_list == ["http://a.test", "http://b.test"]


def test_reads_workspace_from_env(monkeypatch):
    monkeypatch.setenv("WORKSPACE_NAME", "Pilot X")
    monkeypatch.setenv("WORKSPACE_REGION", "Odisha")
    s = Settings(_env_file=None)
    assert (s.workspace_name, s.workspace_region) == ("Pilot X", "Odisha")
