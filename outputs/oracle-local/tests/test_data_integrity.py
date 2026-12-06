"""Regression tests for the December 2026 data-integrity fixes."""

import datetime, sys, unittest
from pathlib import Path
from types import SimpleNamespace as Bar

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def bars(start, closes, lows=None, highs=None):
    day = datetime.date.fromisoformat(start)
    out = []
    for i, c in enumerate(closes):
        out.append(
            Bar(
                date=(day + datetime.timedelta(days=i)).isoformat(),
                open=c,
                close=c,
                low=(lows or {}).get(i, c * 0.99),
                high=(highs or {}).get(i, c * 1.01),
                volume=1000,
            )
        )
    return out


class HkmaSeriesDoNotShareCache(unittest.TestCase):
    def test_each_hkma_series_has_its_own_cache_key(self):
        from fetch_cache import cache_key

        keys = {
            cache_key('hkma', {'series': s})
            for s in ('HIBOR_ON', 'HIBOR_1M', 'HIBOR_3M', 'AGGREGATE_BALANCE')
        }
        self.assertEqual(len(keys), 4)

    def test_unlisted_provider_keys_on_query_fields(self):
        from fetch_cache import cache_key

        self.assertNotEqual(
            cache_key('new_provider', {'series': 'A'}), cache_key('new_provider', {'series': 'B'})
        )

    def test_payload_for_another_series_is_rejected(self):
        from fetch_cache import series_mismatch

        self.assertTrue(series_mismatch({'data': {'series': 'HIBOR_ON'}}, {'series': 'HIBOR_3M'}))
        self.assertIsNone(series_mismatch({'data': {'series': 'HIBOR_3M'}}, {'series': 'HIBOR_3M'}))


class QuestionDateRange(unittest.TestCase):
    def test_start_and_end_date_cut_off_at_end(self):
        from liquidity import deadline

        self.assertTrue(deadline('由2026年1月1日至2026年3月31日，聯儲局會否減息？').startswith('2026-04-01'))

    def test_order_written_does_not_matter(self):
        from liquidity import deadline

        self.assertTrue(deadline('2026年3月31日前（由2026年1月1日起計）會否減息？').startswith('2026-04-01'))


class BarrierTouch(unittest.TestCase):
    spec = {'barrier_level': 90, 'direction': 'down', 'start_date': '2026-01-01', 'end_date': '2026-12-31'}

    def test_elapsed_touch_makes_event_realised(self):
        from quant import barrier_touch_baseline

        data = bars('2026-01-01', [100] * 120, lows={40: 89.5})
        out = barrier_touch_baseline(data, self.spec, 252, today=datetime.date(2026, 6, 1))
        self.assertTrue(out['already_touched'])
        self.assertEqual(out['probability_pct'], 100.0)
        self.assertEqual(out['first_touch']['date'], '2026-02-10')

    def test_untouched_period_models_only_the_remainder(self):
        from quant import barrier_touch_baseline

        closes = [100 * (1.01 if i % 2 else 0.99) for i in range(150)]
        out = barrier_touch_baseline(
            bars('2026-01-01', closes), self.spec, 252, today=datetime.date(2026, 6, 1)
        )
        self.assertFalse(out['already_touched'])
        self.assertTrue(out['elapsed_coverage_complete'])
        self.assertTrue(0 < out['probability_pct'] < 100)

    def test_missing_year_start_is_not_guessed(self):
        from quant import barrier_touch_baseline

        out = barrier_touch_baseline(
            bars('2026-03-01', [100] * 60), self.spec, 252, today=datetime.date(2026, 5, 1)
        )
        self.assertIsNone(out['probability_pct'])


class YearToDateExtremes(unittest.TestCase):
    def test_intraday_low_of_current_year_is_reported(self):
        from analysis import price_statistics

        history = Bar(symbol='^HSI', bars=bars('2025-12-20', [100] * 40, lows={20: 80}))
        ytd = price_statistics(history)['year_to_date']
        self.assertEqual(ytd['intraday_low'], 80)
        self.assertEqual(ytd['intraday_low_date'], '2026-01-09')
        self.assertTrue(ytd['covers_year_start'])


class ComputedEvidenceReachesModel(unittest.TestCase):
    def test_southbound_cumulative_flows_survive_digest(self):
        from report_split import _stats_digest

        data = {
            'series': 'SOUTHBOUND_NET',
            'statistics': {'latest': 1.0, 'last_date': '2026-10-09'},
            'cumulative_net_buy': {'last_5_days': 1, 'last_21_days': 2, 'last_63_days': 3},
        }
        self.assertEqual(_stats_digest(data)['cumulative_net_buy']['last_63_days'], 3)

    def test_terminal_and_touch_baselines_survive_digest(self):
        from report_split import _stats_digest

        data = {
            'symbol': '^HSI',
            'statistics': {'last_close': 1.0, 'last_date': '2026-10-09', 'year_to_date': {'intraday_low': 1}},
            'terminal_return_baselines': {'overlapping_frequency_pct': 12.0, 'limits': ['x']},
            'barrier_touch': {'already_touched': False},
        }
        out = _stats_digest(data)
        self.assertEqual(out['terminal_return_baselines'], {'overlapping_frequency_pct': 12.0})
        self.assertIn('barrier_touch', out)
        self.assertIn('year_to_date', out)


class TouchPlan(unittest.TestCase):
    def test_barrier_touch_needs_dates_and_direction(self):
        from analysis import validate_plan

        base = {
            'core_variable': 'x',
            'horizon': 'x',
            'priceability': 'x',
            'signals': [
                {
                    'id': 'hsi',
                    'label': '恒指',
                    'layer': '價格',
                    'source': 'yahoo',
                    'ticker': '^HSI',
                    'reason': 'x',
                    'horizon': 'x',
                }
            ],
        }
        ok = validate_plan(
            {
                **base,
                'forecast': {
                    'ticker': '^HSI',
                    'event_type': 'barrier_touch',
                    'barrier_level': 22000,
                    'direction': 'down',
                    'start_date': '2026-01-01',
                    'end_date': '2026-12-31',
                },
            }
        )
        self.assertEqual(ok['signals'][0]['forecast_spec']['event_type'], 'barrier_touch')
        with self.assertRaises(ValueError):
            validate_plan(
                {
                    **base,
                    'forecast': {
                        'ticker': '^HSI',
                        'event_type': 'barrier_touch',
                        'barrier_level': 22000,
                        'direction': 'down',
                    },
                }
            )


class MarketBaselineIsBound(unittest.TestCase):
    def report(self, baseline, **extra):
        from test_probability import calculated_report

        r = calculated_report()
        c = r['probability']['calculation']
        c.update(baseline_pct=baseline, baseline_origin='market_quote', baseline_sources=['poly'], **extra)
        for x in c['channels']:
            x['signal_ids'] = ['poly']
        return r

    def rows(self, *markets):
        from test_audit_fixes import poly_row

        return [poly_row('poly', list(markets))]

    def test_closed_one_dollar_contract_cannot_be_the_baseline(self):
        from probability import materialize
        from test_audit_fixes import pm

        junk = {**pm('Unrelated closed market', 0.12, 0.12, '2026-01-01T00:00:00Z', vol=1), 'closed': True}
        with self.assertRaisesRegex(ValueError, '對照'):
            materialize(self.report(12), self.rows(junk), required=True)

    def test_named_contract_and_side_are_enforced(self):
        from probability import materialize
        from test_audit_fixes import pm

        rows = self.rows(
            pm('Will A happen?', 0.30, 0.31, '2030-01-01T00:00:00Z'),
            pm('Will B happen?', 0.70, 0.71, '2030-01-01T00:00:00Z'),
        )
        materialize(
            self.report(30.5, baseline_contract='Will A happen?', baseline_side='yes'), rows, required=True
        )
        with self.assertRaises(ValueError):
            materialize(
                self.report(70.5, baseline_contract='Will A happen?', baseline_side='yes'),
                rows,
                required=True,
            )
        with self.assertRaisesRegex(ValueError, '不在引用來源'):
            materialize(self.report(30.5, baseline_contract='Will C happen?'), rows, required=True)

    def test_interpolation_needs_recomputable_anchors(self):
        from probability import materialize
        from test_audit_fixes import pm

        r = self.report(40)
        r['probability']['calculation']['baseline_origin'] = 'maturity_interpolation'
        with self.assertRaisesRegex(ValueError, '插值'):
            materialize(
                r,
                self.rows(pm('Will A happen?', 0.30, 0.31, '2030-01-01T00:00:00Z')),
                required=True,
                anchors={'families': []},
            )


class OfficialTargetBaseline(unittest.TestCase):
    SPEC = {'type': 'numeric_forecast', 'unit': '%', 'target': '香港全年平均失業率（未經季節性調整）'}
    ROWS = [
        {
            'id': 'hk_unemployment_baseline',
            'status': 'ok',
            'provider': 'censtatd_hk_unemployment',
            'data': {'units': '%', 'baseline': {'value': 3.7, 'period': '2025'}},
        },
        {'id': 'brent', 'status': 'error', 'provider': 'yahoo', 'data': None},
    ]

    def test_failed_background_source_does_not_excuse_missing_number(self):
        from answer_types import materialize_answer
        from test_answer_types import numeric

        r = numeric()
        r['answer']['calculation'] = None
        with self.assertRaisesRegex(ValueError, '官方目標基準'):
            materialize_answer(r, self.ROWS, self.SPEC)

    def test_proxy_cannot_replace_official_target(self):
        from answer_types import materialize_answer
        from test_answer_types import numeric

        rows = self.ROWS + [
            {'id': 'proxy', 'status': 'ok', 'provider': 'fred', 'data': {'baseline': {'value': 4.0}}}
        ]
        r = numeric()
        r['answer']['calculation']['baseline'] = {'signal_id': 'proxy', 'path': ['baseline', 'value']}
        with self.assertRaisesRegex(ValueError, '官方目標序列'):
            materialize_answer(r, rows, self.SPEC)


class LeftoverNumbers(unittest.TestCase):
    def report(self):
        return {
            'probability': {
                'estimate': 27.6,
                'range': [27.6, 30.0],
                'sensitivity': [{'estimate': 30.0}],
                'calculation': {
                    'baseline_pct': 27.6,
                    'target_given_baseline_pct': 100,
                    'target_without_baseline_pct': 0,
                },
            },
            'scenarios': [{'probability': 27.6}, {'probability': 72.4}],
            'headline_summary': '年底前觸及機會約27.6%。',
            'conclusion': '原34.8%依賴無證據支持的先驗，現只作敏感度示例；模型估計約27.6%。',
            'sub_conclusions': [
                {'judgment': '34.8%只能作初步研究值，過去是否達標仍未解決。'},
                {'judgment': '科技股21期跌8.65%，支持下行。'},
            ],
        }

    def test_superseded_probability_is_flagged(self):
        from evaluation import stale_number_findings

        found = stale_number_findings(self.report())
        self.assertEqual([f['location'] for f in found], ['sub_conclusions[0].judgment'])

    def test_audit_adds_program_findings_and_allows_fixing_sub_conclusions(self):
        from evaluation import audit_and_revise
        import json

        calls = []

        def generate(prompt):
            calls.append(prompt)
            if 'original_report' in prompt:
                self.assertIn('sub_conclusions', prompt)
                return json.dumps(
                    {'changes': [{'path': '/sub_conclusions/0/judgment', 'value': '27.6%為條件演算值。'}]}
                )
            return json.dumps({'findings': []})

        report, audit, _ = audit_and_revise(
            self.report(), [], {}, generate, lambda r, rows: r, lambda r: r, focused=True
        )
        self.assertTrue(audit['passed'])
        self.assertEqual(report['sub_conclusions'][0]['judgment'], '27.6%為條件演算值。')


class ResumeRetriesFailures(unittest.TestCase):
    def test_failed_and_new_signals_are_fetched_again(self):
        from server import resume_targets

        d = {
            'plan': {'signals': [{'id': a} for a in ('ok', 'failed', 'lead', 'new')]},
            'sources': [
                {'id': 'ok', 'status': 'ok'},
                {'id': 'failed', 'status': 'error'},
                {'id': 'lead', 'status': 'lead'},
            ],
        }
        self.assertEqual([s['id'] for s in resume_targets(d)], ['failed', 'new'])


class TargetIsNeverBackground(unittest.TestCase):
    def plan(self, *signals):
        return {
            'core_variable': 'x',
            'horizon': '2026-01-01至2026-12-31',
            'priceability': 'x',
            'signals': list(signals),
        }

    def sig(self, sid, ticker, layer='價格'):
        return {
            'id': sid,
            'source': 'yahoo',
            'ticker': ticker,
            'label': sid,
            'layer': layer,
            'reason': 'x',
            'horizon': 'x',
        }

    def test_hang_seng_in_traditional_spelling_uses_hk_profile(self):
        from signal_policy import profile

        self.assertEqual(profile('今年香港恆指有幾大機率會跌到去22,000'), 'hk_market')

    def test_target_signal_is_core_in_any_profile(self):
        from signal_policy import apply_policy

        p = apply_policy('黃金會唔會升', self.plan(self.sig('hsi_target', '^HSI', '目標指數')))
        self.assertEqual(p['signals'][0]['tier'], 'core')

    def test_general_profile_keeps_planner_signals_as_core_and_controls_as_background(self):
        from signal_policy import apply_policy

        p = apply_policy('某公司債違約機會', self.plan(self.sig('issuer', 'XYZ'), self.sig('market', 'SPY')))
        self.assertEqual(
            {s['id']: s['tier'] for s in p['signals']}, {'issuer': 'core', 'market': 'background'}
        )


class StageReasoningEffort(unittest.TestCase):
    def test_default_is_unchanged_and_stage_override_applies(self):
        from unittest.mock import patch
        import server

        self.assertEqual(server.reasoning_effort('訊號規劃'), server.CODEX_REASONING_EFFORT)
        with patch.object(
            server,
            'config',
            return_value={'model': {'reasoning_effort': {'planning': 'high', 'layers': 'bogus'}}},
        ):
            self.assertEqual(server.reasoning_effort('訊號規劃（自動重試）'), 'high')
            self.assertEqual(server.reasoning_effort('分層：價格'), server.CODEX_REASONING_EFFORT)
            self.assertEqual(server.reasoning_effort('綜合結論'), server.CODEX_REASONING_EFFORT)


class PriceOutlookLadder(unittest.TestCase):
    def bars(self):
        import math, random

        random.seed(7)
        price = 100
        out = []
        day = datetime.date(2022, 1, 1)
        for i in range(900):
            close = price * math.exp(random.gauss(0, 0.01))
            out.append(
                Bar(
                    date=(day + datetime.timedelta(days=i)).isoformat(),
                    open=price,
                    close=close,
                    high=max(price, close) * 1.003,
                    low=min(price, close) * 0.997,
                    volume=1,
                )
            )
            price = close
        return out, day + datetime.timedelta(days=900)

    def test_ladder_is_complete_and_coherent(self):
        from quant import price_outlook

        bars, today = self.bars()
        out = price_outlook(
            bars, {'end_date': (today + datetime.timedelta(days=90)).isoformat()}, 252, today=today
        )
        self.assertEqual([x['change_pct'] for x in out['ladder']], [-20, -10, -5, 5, 10, 20])
        for x in out['ladder']:
            # Touching a level during the period is always at least as likely as finishing beyond it.
            self.assertGreaterEqual(x['touch_model_pct'] + 1e-9, x['finish_beyond_model_pct'])
        far, near = out['ladder'][0], out['ladder'][2]
        self.assertLess(far['finish_beyond_model_pct'], near['finish_beyond_model_pct'])
        self.assertTrue(40 < out['finish_higher_model_pct'] < 50)
        q = out['model_quantiles']
        self.assertTrue(q['10'] < q['50'] < q['90'])

    def test_plan_accepts_open_price_question(self):
        from analysis import validate_plan

        plan = {
            'core_variable': 'x',
            'horizon': 'x',
            'priceability': 'x',
            'forecast': {
                'ticker': '^HSI',
                'event_type': 'price_outlook',
                'end_date': (datetime.date.today() + datetime.timedelta(days=60)).isoformat(),
            },
            'signals': [
                {
                    'id': 'hsi',
                    'label': '恒指',
                    'layer': '價格',
                    'source': 'yahoo',
                    'ticker': '^HSI',
                    'reason': 'x',
                    'horizon': 'x',
                }
            ],
        }
        self.assertEqual(validate_plan(plan)['signals'][0]['forecast_spec']['event_type'], 'price_outlook')


class RealisedEventLabel(unittest.TestCase):
    def test_verified_touch_is_labelled_as_fact(self):
        from probability import materialize
        from test_probability import calculated_report
        r = calculated_report(); c = r['probability']['calculation']
        c.update(baseline_pct=100, target_given_baseline_pct=100, target_without_baseline_pct=100, baseline_origin='statistical_model')
        for alt in c['alternatives']:
            alt.update(baseline_pct=100, target_given_baseline_pct=100, target_without_baseline_pct=100)
        sid = c['baseline_sources'][0]
        rows = [{'id': x, 'status': 'ok', 'data': {}} for x in {sid, *[i for ch in c['channels'] for i in ch['signal_ids']]}]
        rows[0]['data'] = {'barrier_touch': {'already_touched': True, 'first_touch': {'date': '2026-11-23'}}}
        out = materialize(r, rows, required=True)
        self.assertIn('已實現', out['probability']['kind'])
        self.assertEqual(out['probability']['calculation']['verified_on'], '2026-11-23')

    def test_verified_origin_needs_a_verified_touch(self):
        from probability import materialize
        from test_probability import calculated_report
        r = calculated_report(); r['probability']['calculation']['baseline_origin'] = 'verified_data'
        ids = {r['probability']['calculation']['baseline_sources'][0], *[i for ch in r['probability']['calculation']['channels'] for i in ch['signal_ids']]}
        with self.assertRaisesRegex(ValueError, 'verified_data'):
            materialize(r, [{'id': x, 'status': 'ok', 'data': {}} for x in ids], required=True)


class DisabledSources(unittest.TestCase):
    def test_blocked_web_search_is_not_planned(self):
        from analysis import validate_plan
        plan = {'core_variable': 'x', 'horizon': 'x', 'priceability': 'x', 'signals': [
            {'id': 'w', 'label': 'x', 'layer': 'x', 'source': 'web', 'search': 'Centaline CCL', 'reason': 'x', 'horizon': 'x'},
            {'id': 'hsi', 'label': 'x', 'layer': 'x', 'source': 'yahoo', 'ticker': '^HSI', 'reason': 'x', 'horizon': 'x'}]}
        out = validate_plan(plan)
        self.assertEqual([s['id'] for s in out['signals']], ['hsi'])
        self.assertEqual(out['rejected_signals'][0]['id'], 'w')


if __name__ == '__main__':
    unittest.main()
