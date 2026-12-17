# Lexicon files

`pnpm lexicon:build` writes one generated file per language here, for example
`es-ES.json`, and `pnpm lexicon:import` loads it into the `lexemes` collection. The
JSON files are not committed (see `.gitignore`); rebuild them locally.

Supported languages: `es-ES` (the default), `pt-PT` and `de-DE`. Pass `--language` to
both commands for the others, for example `pnpm lexicon:build --language pt-PT` and
`pnpm lexicon:import --language pt-PT`.

## Format

```json
{
  "language": "es-ES",
  "entries": [{ "lemma": "tener", "pos": "VERB", "rank": 20, "cefrBand": "A1" }]
}
```

- `pos` is a spaCy universal part-of-speech tag. Proper nouns, numbers,
  punctuation, symbols and `X` are excluded.
- `rank` starts at 1 for the most frequent lemma. Each `(lemma, pos)` and each rank
  appears once.
- `cefrBand` follows the rank: A1 up to 1,000, A2 up to 2,000, B1 up to 4,000, B2
  up to 8,000, C1 up to 16,000, C2 above.

## How it is built

The 30,000 most frequent word forms of the language come from wordfreq. Each form
is lemmatized on its own with the language's spaCy pipeline, frequencies are summed
per `(lemma, pos)`, excluded parts of speech, non-alphabetic forms and forms that
split into several tokens are dropped, and the top 20,000 lemmas are kept (fewer
when the forms yield fewer lemmas).

## Attribution and license

The frequencies come from [wordfreq](https://github.com/rspeer/wordfreq) by Robyn
Speer, whose data is licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The lexicon files
are derived from that data and are shared under the same license, with credit to
wordfreq and its sources: Google Books Ngrams (<http://books.google.com/ngrams>),
Wikipedia, the Leeds Internet Corpus, ParaCrawl, OPUS OpenSubtitles 2018
(OpenSubtitles, <http://www.opensubtitles.org/>), the SUBTLEX word lists by Marc
Brysbaert et al. (freely available data,
<http://crr.ugent.be/programs-data/subtitle-frequencies>), and Twitter.

Cite wordfreq as: Robyn Speer. (2022). rspeer/wordfreq: v3.0 (v3.0.2). Zenodo.
<https://doi.org/10.5281/zenodo.7199437>

Lemmas are produced by spaCy's `es_core_news_sm` pipeline (GNU GPL 3.0).
