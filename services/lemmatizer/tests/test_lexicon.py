import json
from collections.abc import Sequence
from pathlib import Path

import pytest

from lemmatizer.lexicon import (
    WORDFREQ_CODES,
    Analyzer,
    FormAnalysis,
    LexiconFile,
    band_for_rank,
    build_entries,
    main,
    spacy_analyzer,
)
from lemmatizer.pipeline import MODELS

# A stub analyzer: each form maps to a fixed reading, so aggregation is testable
# without wordfreq or the model.
READINGS: dict[str, FormAnalysis] = {
    "de": FormAnalysis(lemma="de", pos="ADP", is_alpha=True, token_count=1),
    "tiene": FormAnalysis(lemma="tener", pos="VERB", is_alpha=True, token_count=1),
    "tengo": FormAnalysis(lemma="tener", pos="VERB", is_alpha=True, token_count=1),
    "tuvimos": FormAnalysis(lemma="tener", pos="VERB", is_alpha=True, token_count=1),
    "casa": FormAnalysis(lemma="casa", pos="NOUN", is_alpha=True, token_count=1),
    "casas": FormAnalysis(lemma="casa", pos="NOUN", is_alpha=True, token_count=1),
    "madrid": FormAnalysis(lemma="Madrid", pos="PROPN", is_alpha=True, token_count=1),
    "2020": FormAnalysis(lemma="2020", pos="NUM", is_alpha=False, token_count=1),
    "x": FormAnalysis(lemma="x", pos="X", is_alpha=True, token_count=1),
    "del": FormAnalysis(lemma="", pos="", is_alpha=False, token_count=2),
    "co2": FormAnalysis(lemma="co2", pos="NOUN", is_alpha=False, token_count=1),
}


def stub(forms: Sequence[str]) -> list[FormAnalysis]:
    return [READINGS[form] for form in forms]


FORMS = [
    ("de", 0.05),
    ("madrid", 0.04),
    ("casa", 0.002),
    ("tiene", 0.003),
    ("2020", 0.002),
    ("del", 0.02),
    ("tengo", 0.001),
    ("casas", 0.0015),
    ("x", 0.01),
    ("tuvimos", 0.0005),
    ("co2", 0.001),
]


def test_aggregates_frequency_by_lemma_and_pos() -> None:
    entries = build_entries(FORMS, stub)
    # tener = 0.003 + 0.001 + 0.0005 > casa = 0.002 + 0.0015
    assert [(e.lemma, e.pos, e.rank) for e in entries] == [
        ("de", "ADP", 1),
        ("tener", "VERB", 2),
        ("casa", "NOUN", 3),
    ]


def test_drops_excluded_pos_multi_token_and_non_alphabetic_forms() -> None:
    lemmas = {e.lemma for e in build_entries(FORMS, stub)}
    assert lemmas.isdisjoint({"Madrid", "2020", "x", "", "co2"})


def test_keeps_only_the_top_lemmas() -> None:
    assert [e.lemma for e in build_entries(FORMS, stub, limit=2)] == ["de", "tener"]


@pytest.mark.parametrize(
    ("rank", "band"),
    [
        (1, "A1"),
        (1_000, "A1"),
        (1_001, "A2"),
        (2_000, "A2"),
        (2_001, "B1"),
        (4_000, "B1"),
        (4_001, "B2"),
        (8_000, "B2"),
        (8_001, "C1"),
        (16_000, "C1"),
        (16_001, "C2"),
        (20_000, "C2"),
    ],
)
def test_band_for_rank(rank: int, band: str) -> None:
    assert band_for_rank(rank) == band


def test_spacy_analyzer_reads_single_forms() -> None:
    readings = spacy_analyzer("es_core_news_sm")(["tuvimos", "Madrid", "del", "3"])
    assert (readings[0].lemma, readings[0].pos, readings[0].token_count) == (
        "tener",
        "VERB",
        1,
    )
    assert readings[3].is_alpha is False


def test_main_writes_the_import_format(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "lemmatizer.lexicon.wordfreq_forms", lambda _language, count=0: FORMS[: count or None]
    )
    monkeypatch.setattr("lemmatizer.lexicon.spacy_analyzer", lambda _model: stub)
    out = tmp_path / "es-ES.json"
    main(["--language", "es-ES", "--out", str(out)])
    raw = json.loads(out.read_text(encoding="utf-8"))
    assert set(raw) == {"language", "entries"}
    lexicon = LexiconFile.model_validate(raw)
    assert lexicon.language == "es-ES"
    assert lexicon.entries[1].model_dump() == {
        "lemma": "tener",
        "pos": "VERB",
        "rank": 2,
        "cefrBand": "A1",
    }
    ranks = [e.rank for e in lexicon.entries]
    assert ranks == list(range(1, len(ranks) + 1))


@pytest.mark.parametrize(("language", "code"), [("pt-PT", "pt"), ("de-DE", "de")])
def test_main_builds_portuguese_and_german(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, language: str, code: str
) -> None:
    seen: dict[str, str] = {}

    def forms(lang: str, count: int = 0) -> list[tuple[str, float]]:
        seen["wordfreq"] = WORDFREQ_CODES[lang]
        return FORMS[: count or None]

    def analyzer(model: str) -> Analyzer:
        seen["model"] = model
        return stub

    monkeypatch.setattr("lemmatizer.lexicon.wordfreq_forms", forms)
    monkeypatch.setattr("lemmatizer.lexicon.spacy_analyzer", analyzer)
    out = tmp_path / f"{language}.json"
    main(["--language", language, "--out", str(out)])
    lexicon = LexiconFile.model_validate(json.loads(out.read_text(encoding="utf-8")))
    assert lexicon.language == language
    assert seen == {"wordfreq": code, "model": MODELS[language]}
