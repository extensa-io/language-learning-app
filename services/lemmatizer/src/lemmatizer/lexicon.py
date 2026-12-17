"""Builds `data/lexicon/<language>.json`: frequent lemmas with rank and CEFR band.

Run with `pnpm lexicon:build` (`python -m lemmatizer.lexicon`). Word frequencies come
from wordfreq (CC BY-SA 4.0); see data/lexicon/README.md.
"""

import argparse
import json
import time
from collections.abc import Callable, Iterable, Sequence
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from lemmatizer.pipeline import MODELS, Pos, load_pipeline

CefrBand = Literal["A1", "A2", "B1", "B2", "C1", "C2"]

# Upper rank of each band, from design.md placement bands; above C1 is C2.
BAND_UPPER_RANKS: tuple[tuple[int, CefrBand], ...] = (
    (1_000, "A1"),
    (2_000, "A2"),
    (4_000, "B1"),
    (8_000, "B2"),
    (16_000, "C1"),
)

# Parts of speech that are not vocabulary to learn.
EXCLUDED_POS: frozenset[str] = frozenset({"PROPN", "NUM", "PUNCT", "SYM", "X", "SPACE"})

WORD_FORMS = 30_000
LEMMAS = 20_000

# wordfreq uses ISO 639-1 codes without region.
WORDFREQ_CODES: dict[str, str] = {"de-DE": "de", "es-ES": "es", "pt-PT": "pt"}

REPO_ROOT = Path(__file__).resolve().parents[4]


class FormAnalysis(BaseModel):
    """spaCy's reading of one word form in isolation."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    lemma: str
    pos: str
    is_alpha: bool
    token_count: int = Field(ge=0)


class LexiconEntry(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    lemma: str = Field(min_length=1, max_length=100)
    pos: Pos
    rank: int = Field(ge=1)
    cefrBand: CefrBand


class LexiconFile(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    language: str = Field(pattern=r"^[a-z]{2}-[A-Z]{2}$")
    entries: list[LexiconEntry]


Analyzer = Callable[[Sequence[str]], list[FormAnalysis]]


def band_for_rank(rank: int) -> CefrBand:
    for upper, band in BAND_UPPER_RANKS:
        if rank <= upper:
            return band
    return "C2"


def build_entries(
    forms: Iterable[tuple[str, float]],
    analyze_forms: Analyzer,
    limit: int = LEMMAS,
) -> list[LexiconEntry]:
    """Aggregates form frequencies by `(lemma, pos)` and ranks the top `limit` lemmas.

    Forms that spaCy splits into several tokens, non-alphabetic forms and excluded
    parts of speech are skipped. Ties keep the order of first appearance.
    """
    pairs = list(forms)
    analyses = analyze_forms([form for form, _ in pairs])
    totals: dict[tuple[str, str], float] = {}
    for (_, frequency), analysis in zip(pairs, analyses, strict=True):
        if analysis.token_count != 1 or not analysis.is_alpha:
            continue
        if analysis.pos in EXCLUDED_POS or analysis.lemma == "":
            continue
        key = (analysis.lemma, analysis.pos)
        totals[key] = totals.get(key, 0.0) + frequency
    ranked = sorted(totals.items(), key=lambda item: -item[1])[:limit]
    return [
        LexiconEntry.model_validate(
            {"lemma": lemma, "pos": pos, "rank": rank, "cefrBand": band_for_rank(rank)}
        )
        for rank, ((lemma, pos), _) in enumerate(ranked, start=1)
    ]


def spacy_analyzer(model: str) -> Analyzer:
    nlp = load_pipeline(model)

    def analyze_forms(forms: Sequence[str]) -> list[FormAnalysis]:
        results: list[FormAnalysis] = []
        for doc in nlp.pipe(forms, batch_size=1_000):
            tokens = [token for token in doc if not token.is_space]
            first = tokens[0] if len(tokens) == 1 else None
            results.append(
                FormAnalysis(
                    lemma=first.lemma_ if first is not None else "",
                    pos=first.pos_ if first is not None else "",
                    is_alpha=first.is_alpha if first is not None else False,
                    token_count=len(tokens),
                )
            )
        return results

    return analyze_forms


def wordfreq_forms(language: str, count: int = WORD_FORMS) -> list[tuple[str, float]]:
    """The `count` most frequent word forms with their frequencies."""
    from wordfreq import top_n_list, word_frequency  # noqa: PLC0415 - build-only dependency

    code = WORDFREQ_CODES[language]
    words: list[str] = top_n_list(code, count)
    return [(word, float(word_frequency(word, code))) for word in words]


def build_lexicon(language: str) -> LexiconFile:
    entries = build_entries(wordfreq_forms(language), spacy_analyzer(MODELS[language]))
    return LexiconFile(language=language, entries=entries)


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="pnpm lexicon:build")
    parser.add_argument("--language", default="es-ES", choices=sorted(MODELS))
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args(argv)
    language: str = args.language
    out: Path = args.out or REPO_ROOT / "data" / "lexicon" / f"{language}.json"

    started = time.perf_counter()
    lexicon = build_lexicon(language)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(lexicon.model_dump(), ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    elapsed = time.perf_counter() - started
    print(
        f"lexicon:build: {language}: {len(lexicon.entries)} lemmas written to {out} "
        f"in {elapsed:.1f}s"
    )


if __name__ == "__main__":
    main()
