// Price outlook ladder and data-benchmark comparison inside the one-glance summary.
// Everything here is read from program-computed evidence (sources[].data), never from model prose.

function priceOutlook(job) {
  for (const s of job?.sources || []) if (s.status === "ok" && s.data?.price_outlook) return { source: s, outlook: s.data.price_outlook };
  return null;
}

function pct(value) {
  if (value == null || !isFinite(value)) return "—";
  return (value >= 99.5 ? ">99" : value < 0.5 ? "<1" : Math.round(value)) + "%";
}

function priceLevel(value) {
  if (value == null || !isFinite(value)) return "—";
  return value >= 1000 ? Math.round(value).toLocaleString("en-US") : String(Number(value.toPrecision(4)));
}

// The plain data baseline for the headline probability, so a reader can see whether a low number
// comes from the event being rare or from the research judgment.
function dataBenchmark(job) {
  const sources = job?.sources || [];
  for (const s of sources) {
    const t = s.status === "ok" && s.data?.barrier_touch;
    if (t && t.probability_pct != null)
      return { value: t.probability_pct, label: t.already_touched ? "已核實期內已觸及" : "已核實未觸及＋首達模型" };
  }
  for (const s of sources) {
    const b = s.status === "ok" && s.data?.terminal_return_baselines;
    if (!b) continue;
    const model = (b.constant_volatility_scenarios || [])
      .filter((x) => x.assumed_annual_drift_pct === 0)
      .sort((a, b2) => b2.volatility_observations - a.volatility_observations)[0];
    if (model) return { value: model.probability_pct, label: "零漂移波幅模型（期末）", history: b.non_overlapping_frequency_pct };
  }
  return null;
}

function renderOutlookAndBenchmark(box, report) {
  const p = report?.probability;
  const bench = !report?.answer && p?.estimate != null ? dataBenchmark(last) : null;
  if (bench) {
    const diff = p.estimate - bench.value;
    const row = el("div", undefined, "benchmark");
    row.append(
      el("span", "數據基準 " + pct(bench.value) + "（" + bench.label + (bench.history != null ? "；歷史非重疊頻率 " + pct(bench.history) : "") + "）"),
      el(
        "span",
        "研究估計 " + p.estimate + "%" + (Math.abs(diff) < 1 ? "，與基準相若" : "，" + (diff > 0 ? "高於" : "低於") + "基準 " + Math.abs(diff).toFixed(1) + " 個百分點"),
        "benchmark-diff",
      ),
    );
    const why = String(p.calculation?.baseline_reason || p.calculation?.conditional_reason || "").split(/(?<=[。！？])/)[0];
    if (Math.abs(diff) >= 1 && why) row.append(cited("p", "原因：" + why));
    const top = box.querySelector(".summary-top");
    top ? top.after(row) : box.append(row);
  }
  const found = priceOutlook(last);
  if (!found) return;
  const o = found.outlook;
  const wrap = el("div", undefined, "outlook");
  wrap.append(
    el("h3", "價格分佈參照 · " + (found.source.name || found.source.id) + " · 至 " + o.end_date),
    el(
      "p",
      "以 " + o.reference_close.date + " 收市 " + priceLevel(o.reference_close.close) + " 起計，期末高於現價：模型 " + pct(o.finish_higher_model_pct) +
        "｜歷史 " + pct(o.finish_higher_history_pct) + "。80% 範圍約 " + priceLevel(o.model_quantiles["10"]) + "–" + priceLevel(o.model_quantiles["90"]) +
        "（中位 " + priceLevel(o.model_quantiles["50"]) + "）。",
      "outlook-lead",
    ),
  );
  wrap.append(
    table(
      ["變動", "價位", "期末超越（模型｜歷史）", "期間曾觸及（模型｜歷史）"],
      o.ladder.map((x) => [
        (x.change_pct > 0 ? "+" : "") + x.change_pct + "%",
        priceLevel(x.level),
        pct(x.finish_beyond_model_pct) + "｜" + pct(x.finish_beyond_history_pct),
        pct(x.touch_model_pct) + "｜" + pct(x.touch_history_pct),
      ]),
    ),
    el("p", "「期末超越」看到期當日收市；「期間曾觸及」看期內任何一日最高／最低價，所以數字通常較大。兩者都是由歷史及波幅計出的參照，不是研究結論。", "muted"),
  );
  box.append(wrap);
}

// Insert after the summary is drawn; renderSummary is a global function declared earlier.
{
  const draw = renderSummary;
  renderSummary = function (r) {
    draw(r);
    const box = $("#quick-summary");
    if (box) renderOutlookAndBenchmark(box, r);
  };
}
