"""Environment-backed settings for the lemmatizer service."""

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Validated at startup; a missing or too-short token fails fast."""

    model_config = SettingsConfigDict(extra="ignore", hide_input_in_errors=True)

    lemmatizer_token: SecretStr = Field(min_length=16)

    def token_bytes(self) -> bytes:
        return self.lemmatizer_token.get_secret_value().encode("utf-8")


def load_settings() -> Settings:
    return Settings()
