"""Recompute a disclosed research estimate; arithmetic is not statistical calibration."""

import copy, math

INSTRUCTION = '''
研究估計規範（取代上文要求無法數據識別便不選中心的規則）：
原作要求根據多層訊號作權重判斷，提供一個具體初步機率。有相關市場證據時，必須選出你認為最合理的一組主要假設，不能只展示等權示例、取區間中點或留空中心。此為主觀研究估計，不是已知真實機率、不是校準預測。缺乏回測或完全同名合約不構成取消中心的理由；但資料全失敗或與問題無關時不可虛構。
請加入 probability.calculation：
{"method":"conditional_bridge","baseline_event":"被定價的基準事件B，與目標T區分","baseline_pct":基準機率百分數,"baseline_origin":"market_quote / maturity_interpolation / statistical_model / analyst_prior / verified_data（只限證據barrier_touch.already_touched為真，即事件已由程式核實發生）","baseline_contract":"market_quote時必填：所用合約的id或完整question","baseline_side":"yes或no（讀Yes價或其反向）","baseline_reason":"實際報價/計算或明示的研究先驗及理由，引用[id]","baseline_sources":["真實成功訊號id"],"target_given_baseline_pct":P(T|B)百分數,"target_without_baseline_pct":P(T|非B)百分數,"conditional_reason":"為何選這兩個主要參數而非鄰近替代值；數據支撐方向，數值幅度是研究判斷時必須明說","channels":[{"name":"獨立經濟渠道","signal_ids":["id"],"effect":"支持/反對/中性","reason":"實際數據如何影響基準、條件參數或保持不調整；同類相關資產合併一個渠道"}],"alternatives":[{"case":"另一合理假設","baseline_pct":數值,"target_given_baseline_pct":數值,"target_without_baseline_pct":數值,"reason":"引用[id]說明變動；最少兩組，至少一組移除最重要的分析渠道"}]}
程式按 P(T)=P(B)P(T|B)+(1−P(B))P(T|非B) 重算中心與替代情境，不接受只寫一個無計算依據的數字。主要假設及每個alternatives必須完整填入baseline_pct、target_given_baseline_pct、target_without_baseline_pct三個有限數字，禁止null、字串或省略。所有參數單位0至100；至少3個不同經濟渠道。所有baseline_sources和signal_ids只用events.sources.id或signals.id；合約market ID不是signal id，應以該合約hits中列出的來源id引用。不把價格相關係數當條件機率。baseline若取市場報價/期限插值，數字須能從附帶證據核對；無市場錨時可以明示研究先驗，禁止假稱歷史頻率。T與B不完全同義時不要假設子集；明示兩個條件參數的定義及期限。B=T且期限完全一致時，條件參數為100及0，其他渠道可用於信心及敏感度，不強迫調整。累計合約涉及過去事件時，須有證據排除過去已觸發，否則另選前瞻基準或明示條件性研究先驗，不能直接當未來報價。
直接定價規則：liquidity_anchors.direct列出期限與問題截止相差不超過14日的高成交Yes/No合約，no_mid_pct為「事件不發生」合約的反向讀數。若其條款與問題相同或只差已知不會發生的部分（例如評估前窗口已確認沒有發生），必須以該報價作基準：baseline_origin=market_quote，baseline_pct取買賣價範圍內或其反向讀數，baseline_sources引用該signal_id。只有條款確實不同時才可用研究先驗，並須填direct_anchor_reason逐條說明差異。程式會核對market_quote是否真的出現在引用來源。\nprobability.kind用「主觀研究估計（未經回測校準）」。estimate輸出按上述主要參數計算、保留一位小數；range是主要及替代假設的包絡，不是信賴區間。headline_summary直接回答問題，最多60字；數字以程式計算為準。scenarios用目標發生/未發生兩個互補情境，加入target_outcome:true/false，概率由程式填入。主結論不得再寫沒有優先中心；限制集中一次說明。選值理由不能只有「未識別」或「保守」，須比較為何主選值較其他值貼合實際金融訊號。不要引用新聞。
'''


def compute(b, q, u):
    for v in (b, q, u):
        if type(v) not in (float, int) or not math.isfinite(v) or not 0 <= v <= 100:
            raise ValueError('機率參數必須為0至100有限數值')
    return b * q / 100 + (100 - b) * u / 100


def rounded(value):
    return float(f'{value:.2g}') if 0 < value < 0.1 else round(value, 1)


QUOTE_TOLERANCE_PP = 1.0

MIN_QUOTE_VOLUME_USD = 100000
MAX_QUOTE_SPREAD_PP = 10


def _when(value):
    import datetime

    try:
        if isinstance(value, (int, float)):
            return datetime.datetime.fromtimestamp(value, datetime.timezone.utc)
        return datetime.datetime.fromisoformat(str(value).replace('Z', '+00:00'))
    except (TypeError, ValueError, OSError):
        return None


def tradable(m, checked_at=None):
    """A quote can stand as a market baseline only if the contract is open, unexpired, liquid and tight."""
    import datetime

    now = _when(checked_at) or datetime.datetime.now(datetime.timezone.utc)
    if m.get('closed') or m.get('status') in ('closed', 'settled', 'finalized'):
        return False
    end = _when(m.get('endDate') or m.get('close_time') or m.get('expiration_time'))
    if end is not None and end.tzinfo is not None and end <= now:
        return False
    try:
        volume = float(m.get('volume'))
    except (TypeError, ValueError):
        return False
    if not math.isfinite(volume) or volume < MIN_QUOTE_VOLUME_USD:
        return False
    bid, ask = (
        (m.get('bestBid'), m.get('bestAsk'))
        if m.get('bestBid') is not None
        else (m.get('yes_bid'), m.get('yes_ask'))
    )
    try:
        bid, ask = float(bid), float(ask)
        if bid > 1 or ask > 1:
            bid, ask = bid / 100, ask / 100  # Kalshi quotes in cents
        return 0 <= bid <= ask <= 1 and 100 * (ask - bid) <= MAX_QUOTE_SPREAD_PP
    except (TypeError, ValueError):
        return False


def quoted_values(rows, ids, contract=None, side=None):
    """Prices of tradable event contracts in the cited sources, as percent intervals.
    With a named contract only that contract counts; side 'yes'/'no' fixes the reading direction."""
    import json

    spans = []
    found = []

    def add(lo, hi, scale=100):
        try:
            lo, hi = scale * float(lo), scale * float(hi)
        except (TypeError, ValueError):
            return
        if not (math.isfinite(lo) and math.isfinite(hi)):
            return
        lo, hi = min(lo, hi), max(lo, hi)
        if side != 'no':
            spans.append((lo, hi))
        if side != 'yes':
            spans.append((100 - hi, 100 - lo))

    def named(m):
        return contract is None or str(contract) in {
            str(m.get(k))
            for k in ('id', 'ticker', 'slug', 'conditionId', 'question', 'title')
            if m.get(k) is not None
        }

    for r in rows:
        if r.get('id') not in ids or r.get('status') != 'ok':
            continue
        data = r.get('data')
        markets = []
        if isinstance(data, list):
            markets = [
                m for e in data if isinstance(e, dict) for m in e.get('markets', []) if isinstance(m, dict)
            ]
        elif isinstance(data, dict) and isinstance(data.get('markets'), list):
            markets = [m for m in data['markets'] if isinstance(m, dict)]
        for m in markets:
            if not named(m):
                continue
            found.append(m)
            if not tradable(m, r.get('checked_at')):
                continue
            if m.get('bestBid') is not None and m.get('bestAsk') is not None:
                add(m['bestBid'], m['bestAsk'])
                continue
            if m.get('yes_bid') is not None and m.get('yes_ask') is not None:
                scale = 1 if max(float(m['yes_bid']), float(m['yes_ask'])) > 1 else 100
                add(m['yes_bid'], m['yes_ask'], scale)
    return spans, found


def verify_market_baseline(c, rows, anchors):
    """Audit fix: a baseline labelled as a quote must be readable from the cited evidence."""
    origin = c.get('baseline_origin')
    value = c.get('baseline_pct')
    if origin == 'market_quote':
        contract = c.get('baseline_contract')
        side = c.get('baseline_side')
        if side not in (None, 'yes', 'no'):
            raise ValueError('baseline_side須為yes或no')
        spans, found = quoted_values(rows, set(c.get('baseline_sources', [])), contract, side)
        if contract and not found:
            raise ValueError('基準指定的合約「' + str(contract) + '」不在引用來源內')
        if not spans:
            raise ValueError(
                '基準標為市場報價，但引用來源沒有仍在交易、成交額達USD '
                + f'{MIN_QUOTE_VOLUME_USD:,}'
                + '及買賣差價不超過'
                + str(MAX_QUOTE_SPREAD_PP)
                + '個百分點的合約報價可核對；已收市或低成交合約只能作對照'
            )
        if not any(lo - QUOTE_TOLERANCE_PP <= value <= hi + QUOTE_TOLERANCE_PP for lo, hi in spans):
            raise ValueError(
                f'基準標為市場報價 {value}%，但與引用來源的買賣價、成交價或其反向讀數均不符（容差±{QUOTE_TOLERANCE_PP}個百分點）；請按實際報價修正，或改標研究先驗並說明'
            )
    if origin == 'maturity_interpolation':
        points = [
            x.get(k)
            for f in (anchors or {}).get('families', [])
            for x in f.get('candidates', [])
            for k in ('anchor_pct', 'constant_hazard_anchor_pct')
        ]
        points = [p for p in points if isinstance(p, (int, float))]
        if not points:
            raise ValueError('基準標為期限插值，但程式沒有可由兩端合約重算的插值錨點；請改標研究先驗並說明')
        if not any(abs(value - p) <= QUOTE_TOLERANCE_PP for p in points):
            raise ValueError('基準標為期限插值，但與程式由兩端合約計算的插值錨點不符')
    direct = [d for d in (anchors or {}).get('direct', []) if not d.get('within_window_single_event')]
    if direct and origin in ('analyst_prior', 'statistical_model'):
        reason = c.get('direct_anchor_reason')
        if not (isinstance(reason, str) and reason.strip()):
            names = '；'.join(
                f"{d.get('question')}（Yes {d.get('yes_mid_pct'):.1f}% / 反向 {d.get('no_mid_pct'):.1f}%）"
                for d in direct[:3]
            )
            raise ValueError(
                '有期限吻合的直接定價合約：'
                + names
                + '。請以其報價或反向讀數作基準（baseline_origin=market_quote），或在direct_anchor_reason逐條說明條款為何與問題不符'
            )


def materialize(report, rows, required=False, anchors=None):
    if not isinstance(report, dict):
        return report
    if report.get('probability') is None:
        if required:
            raise ValueError('機率問題需要probability與具體計算')
        return report
    if not isinstance(report['probability'], dict):
        raise ValueError('probability必須為物件')
    result = copy.deepcopy(report)
    p = result['probability']
    c = p.get('calculation')
    if not c:
        if required:
            raise ValueError('新研究報告需要calculation及有理據的主要假設，不能以沒有優先中心代替答案')
        return result  # Historical JSON is never assigned a fabricated center.
    if c.get('method') != 'conditional_bridge':
        raise ValueError('未知機率計算方法')
    good = {r['id'] for r in rows if r.get('status') == 'ok'}

    def text(value):
        return isinstance(value, str) and bool(value.strip())

    def ids(values):
        return (
            isinstance(values, list)
            and bool(values)
            and all(isinstance(v, str) and v in good for v in values)
        )

    for key in ('baseline_event', 'baseline_reason', 'conditional_reason'):
        if not text(c.get(key)):
            raise ValueError('機率計算缺少 ' + key)
    verified = any(
        isinstance(r.get('data'), dict) and (r['data'].get('barrier_touch') or {}).get('already_touched')
        for r in rows
        if r.get('status') == 'ok'
    )
    if (
        verified
        and c.get('baseline_pct') == 100
        and c.get('baseline_origin')
        not in (
            'market_quote',
            'maturity_interpolation',
            'statistical_model',
            'analyst_prior',
        )
    ):
        c['baseline_origin'] = 'verified_data'  # e.g. the model wrote 「現貨觀察紀錄」 for a verified fact
    if c.get('baseline_origin') not in (
        'market_quote',
        'maturity_interpolation',
        'statistical_model',
        'analyst_prior',
        'verified_data',
    ):
        raise ValueError('基準來源類型無效')
    if c.get('baseline_origin') == 'verified_data' and not any(
        isinstance(r.get('data'), dict) and (r['data'].get('barrier_touch') or {}).get('already_touched')
        for r in rows
        if r.get('status') == 'ok'
    ):
        raise ValueError('只有程式已核實事件發生時，基準才可標為verified_data')
    if not ids(c.get('baseline_sources')):
        raise ValueError('基準需引用可用證據')
    verify_market_baseline(c, rows, anchors)
    channels = c.get('channels', [])
    if len(channels) < 3 or len({x.get('name') for x in channels}) < 3:
        raise ValueError('研究估計需要至少三個具名分析渠道')
    for x in channels:
        if (
            not text(x.get('name'))
            or not text(x.get('reason'))
            or not ids(x.get('signal_ids'))
            or x.get('effect') not in ('支持', '反對', '中性')
        ):
            raise ValueError('分析渠道需有可用證據、方向及選值理由')

    def value(case):
        for key in ('baseline_pct', 'target_given_baseline_pct', 'target_without_baseline_pct'):
            v = case.get(key)
            if type(v) not in (int, float) or not math.isfinite(v) or not 0 <= v <= 100:
                raise ValueError(
                    'calculation '
                    + str(case.get('case', '主要假設'))
                    + ' 的 '
                    + key
                    + ' 必須填0至100數字，不可null'
                )
        return compute(
            case['baseline_pct'], case['target_given_baseline_pct'], case['target_without_baseline_pct']
        )

    exact = value(c)
    central = rounded(exact)
    alternatives = c.get('alternatives', [])
    if len(alternatives) < 2:
        raise ValueError('需至少兩個替代假設')
    sensitivities = []
    for case in alternatives:
        if not text(case.get('case')) or not text(case.get('reason')):
            raise ValueError('替代假設需有理由')
        sensitivities.append(
            {'case': case['case'], 'estimate': rounded(value(case)), 'reason': case['reason']}
        )
    p.update(
        estimate=central,
        kind='主觀研究估計（未經回測校準）',
        range=[
            min([central] + [s['estimate'] for s in sensitivities]),
            max([central] + [s['estimate'] for s in sensitivities]),
        ],
        sensitivity=sensitivities,
    )
    c.update(computed_pct=exact, formula='P(T) = P(B) × P(T|B) + (1 − P(B)) × P(T|非B)', calibrated=False)
    # An event the program has already verified from daily highs/lows is a fact, not an estimate.
    touched = next(
        (
            r['data']['barrier_touch']
            for r in rows
            if r.get('status') == 'ok'
            and isinstance(r.get('data'), dict)
            and isinstance(r['data'].get('barrier_touch'), dict)
            and r['data']['barrier_touch'].get('already_touched')
        ),
        None,
    )
    if touched and central == 100:
        first = touched.get('first_touch') or {}
        p['kind'] = '已實現事件（程式按每日最高／最低價核實，非估計）'
        c.update(baseline_origin='verified_data', verified_on=first.get('date'))
    scenarios = result.get('scenarios', [])
    if (
        len(scenarios) != 2
        or {type(x.get('target_outcome')) for x in scenarios} != {bool}
        or {x['target_outcome'] for x in scenarios} != {True, False}
    ):
        raise ValueError('新估計需目標發生與未發生兩個互補情境，target_outcome為true/false')
    for scenario in scenarios:
        scenario['probability'] = central if scenario['target_outcome'] else round(100 - central, 6)
    return result
