"""spaCy pipelines per language, loaded lazily and cached for the process."""

from collections.abc import Callable
from functools import cache
from typing import Literal, TypeGuard, get_args

import spacy
from pydantic import BaseModel, ConfigDict, Field
from spacy.language import Language

Pos = Literal[
    "ADJ",
    "ADP",
    "ADV",
    "AUX",
    "CCONJ",
    "DET",
    "INTJ",
    "NOUN",
    "NUM",
    "PART",
    "PRON",
    "PROPN",
    "PUNCT",
    "SCONJ",
    "SPACE",
    "SYM",
    "VERB",
    "X",
]

POS_TAGS: frozenset[str] = frozenset(get_args(Pos))

# Code points above the Basic Multilingual Plane take two UTF-16 code units.
_LAST_BMP_CODE_POINT = 0xFFFF


def is_pos(value: str) -> TypeGuard[Pos]:
    return value in POS_TAGS


# Supported languages and their spaCy pipelines. Other languages return 422.
MODELS: dict[str, str] = {
    "de-DE": "de_core_news_sm",
    "es-ES": "es_core_news_sm",
    "pt-PT": "pt_core_news_sm",
}

# Components not needed for lemmas and sentences; `senter` replaces the parser.
_EXCLUDED = ["parser", "ner"]


class Token(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    text: str = Field(min_length=1)
    lemma: str = Field(min_length=1)
    pos: Pos
    start: int = Field(ge=0)
    end: int = Field(ge=1)
    isAlpha: bool
    isPunct: bool


class Sentence(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    start: int = Field(ge=0)
    end: int = Field(ge=1)


class Analysis(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    tokens: list[Token]
    sentences: list[Sentence]


@cache
def load_pipeline(model: str) -> Language:
    """Loads `model` once per process with only the tagger, lemmatizer and senter."""
    nlp = spacy.load(model, exclude=_EXCLUDED)
    nlp.enable_pipe("senter")
    return nlp


def utf16_offsets(text: str) -> list[int]:
    """UTF-16 code unit offset of every code point index in `text`, plus the end."""
    offsets = [0] * (len(text) + 1)
    for index, char in enumerate(text):
        offsets[index + 1] = offsets[index] + (2 if ord(char) > _LAST_BMP_CODE_POINT else 1)
    return offsets


def utf16_length(text: str) -> int:
    """Length of `text` as JavaScript counts it."""
    return utf16_offsets(text)[-1]


def analyze(text: str, nlp: Language) -> Analysis:
    """Tokens (without whitespace) and sentences with UTF-16 offsets into `text`."""
    doc = nlp(text)
    to16 = utf16_offsets(text)
    tokens = [
        Token(
            text=token.text,
            lemma=token.lemma_ or token.text,
            pos=token.pos_ if is_pos(token.pos_) else "X",
            start=to16[token.idx],
            end=to16[token.idx + len(token.text)],
            isAlpha=token.is_alpha,
            isPunct=token.is_punct,
        )
        for token in doc
        if not token.is_space and token.text != ""
    ]
    sentences = [
        Sentence(start=to16[span.start_char], end=to16[span.end_char])
        for span in doc.sents
        if span.end_char > span.start_char
    ]
    return Analysis(tokens=tokens, sentences=sentences)


PipelineLoader = Callable[[str], Language]
