"""Lemmatizer FastAPI app. Phase 0 exposes only the authenticated health endpoint."""

import hmac
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from lemmatizer.settings import Settings, load_settings

_bearer = HTTPBearer(auto_error=False)
_UNAUTHORIZED_HEADERS = {"WWW-Authenticate": "Bearer"}


class HealthResponse(BaseModel):
    status: Literal["ok"]


def create_app(settings: Settings | None = None) -> FastAPI:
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

    return app


app = create_app()
