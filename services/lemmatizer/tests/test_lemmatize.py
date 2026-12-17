import pytest
from fastapi.testclient import TestClient
from spacy.language import Language

from lemmatizer.app import MAX_TEXT_LENGTH, create_app
from lemmatizer.pipeline import Analysis, load_pipeline, utf16_offsets
from lemmatizer.settings import Settings

TOKEN = "test-token-0123456789abcdef"  # noqa: S105
URL = "/api/lemmatize"
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def _settings() -> Settings:
    return Settings(lemmatizer_token=TOKEN)  # type: ignore[arg-type]


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(create_app(_settings()))


def _post(client: TestClient, body: object, headers: dict[str, str] | None = None) -> Analysis:
    response = client.post(URL, json=body, headers=AUTH if headers is None else headers)
    assert response.status_code == 200, response.text
    return Analysis.model_validate(response.json())


def _utf16_slice(text: str, start: int, end: int) -> str:
    """`text.slice(start, end)` as JavaScript computes it."""
    encoded = text.encode("utf-16-le")
    return encoded[start * 2 : end * 2].decode("utf-16-le")


def test_irregular_preterite_lemmatizes_to_infinitive(client: TestClient) -> None:
    analysis = _post(client, {"language": "es-ES", "text": "Tuvimos una casa."})
    tuvimos = analysis.tokens[0]
    assert (tuvimos.text, tuvimos.lemma, tuvimos.pos) == ("Tuvimos", "tener", "VERB")
    assert tuvimos.isAlpha
    assert not tuvimos.isPunct
    assert analysis.tokens[-1].isPunct


@pytest.mark.parametrize(
    ("language", "text", "form", "lemma"),
    [
        ("pt-PT", "Ontem tivemos uma reunião muito longa.", "tivemos", "ter"),
        ("de-DE", "Gestern ging ich früh über die Straße.", "ging", "gehen"),
    ],
)
def test_portuguese_and_german_irregular_verbs(
    client: TestClient, language: str, text: str, form: str, lemma: str
) -> None:
    analysis = _post(client, {"language": language, "text": text})
    verb = next(t for t in analysis.tokens if t.text == form)
    assert (verb.lemma, verb.pos) == (lemma, "VERB")
    for token in analysis.tokens:
        assert _utf16_slice(text, token.start, token.end) == token.text
    assert any(not t.text.isascii() for t in analysis.tokens)


def test_offsets_slice_the_input(client: TestClient) -> None:
    text = "Ayer tuvimos una reunión.\n\nFue  larga, ¿verdad?"
    analysis = _post(client, {"language": "es-ES", "text": text})
    assert [t.text for t in analysis.tokens][:4] == ["Ayer", "tuvimos", "una", "reunión"]
    for token in analysis.tokens:
        assert text[token.start : token.end] == token.text
    assert all(t.pos != "SPACE" and t.text.strip() == t.text for t in analysis.tokens)
    starts = [t.start for t in analysis.tokens]
    assert starts == sorted(starts)


def test_offsets_are_utf16_code_units(client: TestClient) -> None:
    text = "😀 Tuvimos 🇪🇸 una casa."
    analysis = _post(client, {"language": "es-ES", "text": text})
    for token in analysis.tokens:
        assert _utf16_slice(text, token.start, token.end) == token.text
    casa = next(t for t in analysis.tokens if t.text == "casa")
    # Code point index 17; 😀 and the two flag letters each add one UTF-16 unit.
    assert text.index("casa") == 17
    assert (casa.start, casa.end) == (20, 24)


def test_sentences_cover_the_text(client: TestClient) -> None:
    text = "Hola. ¿Qué tal estás?"
    analysis = _post(client, {"language": "es-ES", "text": text})
    spans = [_utf16_slice(text, s.start, s.end) for s in analysis.sentences]
    assert spans == ["Hola.", "¿Qué tal estás?"]


def test_text_is_used_as_sent(client: TestClient) -> None:
    text = "  casa  "
    analysis = _post(client, {"language": "es-ES", "text": text})
    assert [(t.text, t.start, t.end) for t in analysis.tokens] == [("casa", 2, 6)]


def test_401_without_token(client: TestClient) -> None:
    response = client.post(URL, json={"language": "es-ES", "text": "Hola"})
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_401_with_wrong_token_before_reading_the_body(client: TestClient) -> None:
    response = client.post(
        URL,
        json={"language": "xx"},
        headers={"Authorization": "Bearer wrong-token-0123456789"},
    )
    assert response.status_code == 401


def test_413_over_the_limit(client: TestClient) -> None:
    response = client.post(
        URL, json={"language": "es-ES", "text": "a" * (MAX_TEXT_LENGTH + 1)}, headers=AUTH
    )
    assert response.status_code == 413


def test_413_counts_utf16_units() -> None:
    calls: list[str] = []

    def loader(model: str) -> Language:
        calls.append(model)
        return load_pipeline(model)

    limited = TestClient(create_app(_settings(), pipeline_loader=loader))
    # 25,001 emoji are 50,002 UTF-16 units but only 25,001 code points.
    response = limited.post(URL, json={"language": "es-ES", "text": "😀" * 25_001}, headers=AUTH)
    assert response.status_code == 413
    assert calls == []


def test_accepts_exactly_the_limit(client: TestClient) -> None:
    analysis = _post(client, {"language": "es-ES", "text": "casa " * (MAX_TEXT_LENGTH // 5)})
    assert len(analysis.tokens) == MAX_TEXT_LENGTH // 5


@pytest.mark.parametrize("language", ["fr-FR", "it-IT", "xx-XX"])
def test_422_for_an_unsupported_language(client: TestClient, language: str) -> None:
    response = client.post(URL, json={"language": language, "text": "Bonjour"}, headers=AUTH)
    assert response.status_code == 422


@pytest.mark.parametrize(
    "body",
    [
        {"language": "es", "text": "Hola"},
        {"language": "es-ES", "text": ""},
        {"language": "es-ES"},
        {"text": "Hola"},
        {"language": "es-ES", "text": "Hola", "extra": 1},
        {"language": "es-ES", "text": 42},
    ],
)
def test_422_for_an_invalid_body(client: TestClient, body: dict[str, object]) -> None:
    assert client.post(URL, json=body, headers=AUTH).status_code == 422


def test_pipeline_loads_once_per_model() -> None:
    loads: list[str] = []
    cached: dict[str, Language] = {}

    def loader(model: str) -> Language:
        if model not in cached:
            loads.append(model)
            cached[model] = load_pipeline(model)
        return cached[model]

    counting = TestClient(create_app(_settings(), pipeline_loader=loader))
    for _ in range(3):
        counting.post(URL, json={"language": "es-ES", "text": "Hola"}, headers=AUTH)
    assert loads == ["es_core_news_sm"]
    assert load_pipeline("es_core_news_sm") is load_pipeline("es_core_news_sm")


def test_pipeline_runs_only_the_needed_components() -> None:
    nlp = load_pipeline("es_core_news_sm")
    assert "parser" not in nlp.pipe_names
    assert "ner" not in nlp.pipe_names
    assert {"morphologizer", "lemmatizer", "senter"} <= set(nlp.pipe_names)


@pytest.mark.parametrize(
    ("text", "expected"),
    [("abc", [0, 1, 2, 3]), ("a😀b", [0, 1, 3, 4]), ("", [0])],
)
def test_utf16_offsets(text: str, expected: list[int]) -> None:
    assert utf16_offsets(text) == expected
