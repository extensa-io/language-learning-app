"""Lemmatizer FastAPI app: authenticated health and lemmatize endpoints."""

import hmac
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field

from lemmatizer.pipeline import (
    MODELS,
    Analysis,
    PipelineLoader,
    analyze,
    load_pipeline,
    utf16_length,
)
from lemmatizer.settings import Settings, load_settings

_bearer = HTTPBearer(auto_error=False)
_UNAUTHORIZED_HEADERS = {"WWW-Authenticate": "Bearer"}


# Longest text accepted, in UTF-16 code units as the API counts it.
MAX_TEXT_LENGTH = 50_000


class HealthResponse(BaseModel):
    status: Literal["ok"]


class LemmatizeRequest(BaseModel):
    """`text` is used as sent. Its upper bound is checked separately to answer 413."""

    model_config = ConfigDict(extra="forbid")

    language: str = Field(pattern=r"^[a-z]{2}-[A-Z]{2}$")
    text: str = Field(min_length=1)


def create_app(
    settings: Settings | None = None,
    pipeline_loader: PipelineLoader = load_pipeline,
) -> FastAPI:
    resolved = settings if settings is not None else load_settings()
    expected = resolved.token_bytes()

    def require_token(
        credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    ) -> None:
        provided = credentials.credentials.encode("utf-8") if credentials is not None else b""
        if credentials is None or not hmac.compare_digest(provided, expected):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unauthorized",
                headers=_UNAUTHORIZED_HEADERS,
            )

    app = FastAPI(title="Parlot lemmatizer", docs_url=None, redoc_url=None, openapi_url=None)

    @app.get(
        "/api/lemmatize/health",
        response_model=HealthResponse,
        dependencies=[Depends(require_token)],
    )
    def health() -> HealthResponse:
        return HealthResponse(status="ok")

    @app.post(
        "/api/lemmatize",
        response_model=Analysis,
        dependencies=[Depends(require_token)],
    )
    def lemmatize(body: LemmatizeRequest) -> Analysis:
        if utf16_length(body.text) > MAX_TEXT_LENGTH:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="Text is longer than 50,000 characters.",
            )
        model = MODELS.get(body.language)
        if model is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Unsupported language.",
            )
        return analyze(body.text, pipeline_loader(model))

    return app


app = create_app()
