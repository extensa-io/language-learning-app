from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from lemmatizer.app import HealthResponse, create_app
from lemmatizer.settings import REPO_ENV_FILE, Settings

TOKEN = "test-token-0123456789abcdef"  # noqa: S105
URL = "/api/lemmatize/health"


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(Settings(lemmatizer_token=TOKEN)))  # type: ignore[arg-type]


def test_health_ok_with_valid_token(client: TestClient) -> None:
    response = client.get(URL, headers={"Authorization": f"Bearer {TOKEN}"})
    assert response.status_code == 200
    assert HealthResponse.model_validate(response.json()).status == "ok"
    assert response.json() == {"status": "ok"}


def test_health_401_without_header(client: TestClient) -> None:
    response = client.get(URL)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_health_401_with_wrong_token(client: TestClient) -> None:
    response = client.get(URL, headers={"Authorization": "Bearer wrong-token-0123456789"})
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "header",
    [f"Basic {TOKEN}", TOKEN, "Bearer", "Bearer ", f"Bearer  {TOKEN} extra"],
)
def test_health_401_with_malformed_header(client: TestClient, header: str) -> None:
    response = client.get(URL, headers={"Authorization": header})
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_401_body_does_not_echo_token(client: TestClient) -> None:
    response = client.get(URL, headers={"Authorization": "Bearer wrong-token-0123456789"})
    assert "wrong-token" not in response.text
    assert TOKEN not in response.text


def test_settings_fail_fast_without_token(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("LEMMATIZER_TOKEN", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_settings_error_does_not_leak_token(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LEMMATIZER_TOKEN", "short-secret")
    with pytest.raises(ValidationError) as excinfo:
        Settings(_env_file=None)
    assert "short-secret" not in str(excinfo.value)


def test_settings_repr_hides_token() -> None:
    settings = Settings(lemmatizer_token=TOKEN)  # type: ignore[arg-type]
    assert TOKEN not in repr(settings)


def test_settings_read_token_from_env_file(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.delenv("LEMMATIZER_TOKEN", raising=False)
    env_file = tmp_path / ".env"
    env_file.write_text(f"LEMMATIZER_TOKEN={TOKEN}\n", encoding="utf-8")
    assert Settings(_env_file=env_file).token_bytes() == TOKEN.encode("utf-8")


def test_settings_fail_fast_with_empty_env_file_token(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.delenv("LEMMATIZER_TOKEN", raising=False)
    env_file = tmp_path / ".env"
    env_file.write_text("LEMMATIZER_TOKEN=\n", encoding="utf-8")
    with pytest.raises(ValidationError):
        Settings(_env_file=env_file)


def test_settings_default_env_file_is_repo_root() -> None:
    assert REPO_ENV_FILE.name == ".env"
    assert (REPO_ENV_FILE.parent / "pnpm-workspace.yaml").is_file()
