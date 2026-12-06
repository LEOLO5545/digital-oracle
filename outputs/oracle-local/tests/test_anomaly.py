import unittest
from datetime import date, timedelta

from anomaly import classify, series_metrics, triggers


class AnomalyTests(unittest.TestCase):
    def test_saved_spread_and_ratio_are_promoted(self):
        dates = [(date(2020, 1, 1) + timedelta(days=i)).isoformat() for i in range(250)]
        rows = []
        derived = []
        cases = [
            ('Brent-WTI', 'spread', 'brent', 'wti', 246.5, 98.8),
            ('ITA/SPY', 'ratio', 'ita', 'spy', 1.5, 0.8),
        ]
        for name, mode, left, right, last, percentile in cases:
            values = list(range(1, 250)) + [last]
            series = dict(zip(dates, values))
            self.assertEqual(series_metrics(series)['sample_percentile'], percentile)
            left_closes = {day: value + 1 for day, value in series.items()} if mode == 'spread' else series
            for symbol, closes in [(left, left_closes), (right, dict.fromkeys(dates, 1))]:
                rows.append({
                    'id': symbol, 'name': symbol, 'status': 'ok', 'tier': 'background',
                    'data': {'closes': closes},
                })
            derived.append({'name': name, 'mode': mode, 'signals': [left, right]})

        promotions = classify(rows, {'derived_series': derived}, 'ukraine')
        self.assertEqual({p['name'] for p in promotions if p['derived']}, {'Brent-WTI', 'ITA/SPY'})
        self.assertTrue(all(row['tier'] == 'promoted' for row in rows))

    def test_no_fake_sigma_from_short_history(self):
        s = series_metrics({'2025-01-01': 1, '2025-01-02': 2})
        self.assertNotIn('change_21_std', s)

    def test_middle_percentile_not_promoted(self):
        self.assertEqual(triggers({'sample_percentile': 50}), [])
