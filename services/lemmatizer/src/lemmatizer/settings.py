"""Environment-backed settings for the lemmatizer service."""

from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

# Repo-root .env read by `pnpm dev`; skipped when absent. Real env vars take precedence.
REPO_ENV_FILE = Path(__file__).resolve().parents[4] / ".env"


class Settings(BaseSettings):
    """Validated at startup; a missing or too-short token fails fast."""

    model_config = SettingsConfigDict(
        env_file=REPO_ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    lemmatizer_token: SecretStr = Field(min_length=16)

    def token_bytes(self) -> bytes:
        return self.lemmatizer_token.get_secret_value().encode("utf-8")


def load_settings() -> Settings:
    return Settings()
