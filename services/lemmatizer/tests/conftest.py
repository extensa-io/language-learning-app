import os

# lemmatizer.app builds its module-level app at import time, so the token must exist first.
os.environ.setdefault("LEMMATIZER_TOKEN", "import-time-token-for-tests-only")
