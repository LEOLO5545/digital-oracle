# Digital Oracle Local Workbench

See the [project introduction and setup guide](../../README.md) for installation, features, privacy exclusions, and limitations.

Run from this folder after creating `work/oracle-venv` at the repository root:

```sh
../../work/oracle-venv/bin/python server.py
```

Open http://127.0.0.1:18765. The service is local-only and requires your own authenticated Codex CLI. Runtime state and generated reports must remain outside version control.

## Front end

The browser loads `static/app.js` and `static/style.css`, which are built from the readable sources in `static/src/js` and `static/src/css` (classic scripts concatenated in file-name order). Edit the sources, then run:

```sh
python build_frontend.py          # rebuild
python build_frontend.py --check  # fails if the built files are out of date (also covered by the tests)
```

## December 2026 changes

Data integrity
- HKMA series (overnight / 1M / 3M / 12M HIBOR, aggregate balance) no longer share one cache entry; a payload for a different series than requested is rejected.
- A question with a start and an end date is cut off at the end date.
- "Will X reach/touch Y during the period" questions (`event_type: barrier_touch`) first verify the elapsed part of the period from daily highs and lows; a verified touch is reported as a realised event, otherwise only the remaining period is modelled. Every price signal also carries year-to-date intraday highs and lows.
- Every price question gets a probability ladder (`price_outlook`): finishing beyond and touching −20 %…+20 %, the chance of finishing higher, and 10/50/90 ranges, from the asset's history and a zero-drift constant-volatility model.
- The question's own target asset is never demoted to macro background; 恆指 is routed to the Hong Kong profile.
- Web search is disabled in planning (`fetch.disabled_sources`): every request since October was blocked by a CAPTCHA.

Validation
- When an official target series is available (HK unemployment, RVD housing index) the forecast must be computed from it; failed background sources no longer excuse a direction-only answer, and proxies cannot replace it.
- A market-quote baseline must name a tradable contract (open, unexpired, ≥ USD 100k volume, ≤ 10 pp spread); maturity interpolation must be recomputable from two contracts.
- Probability figures left over from an earlier draft (in the summary, conclusion, sub-conclusions or logic chain) are flagged by the program and fixed in the revision step.

Workflow
- Resuming retries previously failed sources and regenerates the draft when new evidence arrives; layer analysis runs alongside the research roles (up to four at once).
- Signal planning may take 330 s (6 of 22 recorded calls hit the old 240 s limit); reasoning effort can be set per stage in `config/analysis.json` (`model.reasoning_effort`), defaults unchanged.

Reading
- A report opens as a short reading: the answer, why, the counter-evidence, the price ladder and what would change the answer, with a data benchmark beside the headline; the full study is folded below.
- Summary, timeline and PDF share one review state; review findings name report fields in plain words.
- Example questions now include direction and range questions, and a hint suggests asking for direction and range when a question only names a far threshold.

Python sources are formatted with black (`pyproject.toml`). Tests: `tests/test_data_integrity.py`, `tests/test_frontend_build.py`.
