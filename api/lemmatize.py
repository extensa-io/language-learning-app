"""Vercel entrypoint: exposes the lemmatizer ASGI app."""

from lemmatizer.app import app

__all__ = ["app"]
