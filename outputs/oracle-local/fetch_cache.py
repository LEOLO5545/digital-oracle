"""Provider cache keys exclude question-specific labels and retain observation provenance."""

import hashlib, json, datetime

QUERY_FIELDS = ('ticker', 'search', 'commodity', 'series', 'expiration', 'forecast_spec')


def cache_key(provider, plan):
    # Include only parameters consumed by this provider, enabling cross-question reuse.
    fields = {
        'yahoo': ('ticker', 'forecast_spec'),
        'polymarket': ('search',),
        'web': ('search',),
        'cftc': ('commodity',),
        'fred': ('series',),
        'kalshi': ('series',),
        'options': ('ticker', 'expiration', 'forecast_spec'),
        'deribit_options': ('ticker', 'expiration'),
        'edgar': ('ticker',),
        'eastmoney': ('ticker',),
        'deribit': ('ticker',),
        'hkma': ('series',),
    }.get(provider, QUERY_FIELDS)
    # Unlisted providers key on every query field: a shared key let different HKMA series overwrite each other.
    return hashlib.sha256(
        json.dumps([3, provider, {k: plan.get(k) for k in fields}], sort_keys=True).encode()
    ).hexdigest()


def series_mismatch(row, plan):
    """Return an error message when a payload is for a different series than requested."""
    want = plan.get('series')
    got = (row.get('data') or {}).get('series') if isinstance(row.get('data'), dict) else None
    if want and got and str(got) != str(want):
        return f'取回序列 {got} 與要求的 {want} 不符'
    return None


def usable(row, seconds, now):
    try:
        age = (
            datetime.datetime.fromisoformat(now) - datetime.datetime.fromisoformat(row['checked_at'])
        ).total_seconds()
    except (KeyError, ValueError, TypeError):
        return False
    return row.get('status') == 'ok' and 0 <= age < seconds
