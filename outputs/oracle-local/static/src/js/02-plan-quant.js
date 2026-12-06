// Analysis plan, cross-market statistics and price baselines.
function renderPlan(d) {
  const p = d.plan;
  if (!p?.signals) return;
  $("#pipeline").hidden = false;
  document.body.classList.add("analysing");
  const host = $("#plan");
  host.replaceChildren();
  host.append(el("p", "01 / 理解問題與規劃訊號", "eyebrow"));
  for (const [label, key] of [
    ["研究問題", "core_variable"],
    ["時間窗口", "horizon"],
    ["取數前的定價評估", "priceability"],
  ]) {
    if (p[key]) {
      host.append(el("h3", label), el("p", p[key]));
    }
  }
  if (p.answer_spec) {
    const names = {
      probability: "事件機率",
      numeric_forecast: "數值預測",
      binary: "是非判斷",
      comparison: "比較分析",
      explanation: "解釋分析",
    };
    host.append(
      el("h3", "答案形式"),
      el(
        "p",
        (names[p.answer_spec.type] || p.answer_spec.type) +
          (p.answer_spec.unit ? " · 單位：" + p.answer_spec.unit : ""),
      ),
    );
  }
  host.append(el("p", "02 / 市場訊號", "eyebrow"));
  const states = new Map((d.sources || []).map((s) => [s.id, s]));
  const groups = [...new Set(p.signals.map((s) => s.layer))];
  for (const layer of groups) {
    host.append(el("h3", layer));
    const chips = el("div", undefined, "signal-chips");
    for (const sig of p.signals.filter((s) => s.layer === layer)) {
      const state = states.get(sig.id),
        chip = el(
          "span",
          (state ? (state.status === "ok" ? "✓ " : "! ") : "○ ") + sig.label,
          "signal-chip " + (state?.status || "pending"),
        );
      chip.title = sig.reason + "\n時間：" + sig.horizon + (state?.error ? "\n" + state.error : "");
      chips.append(chip);
    }
    host.append(chips);
  }
  const ok = (d.sources || []).filter((s) => s.status === "ok").length,
    failed = (d.sources || []).filter((s) => s.status === "error").length;
  host.append(el("p", `${ok} 已取得 · ${failed} 未取得 · ${p.signals.length} 個規劃訊號`, "coverage"));
  host.append(el("p", "03 / 缺口檢查與反證補查", "eyebrow"));
  if (d.review) {
    const review = el("details");
    review.append(el("summary", "補查前的缺口評估（非最終計數）"), el("p", d.review));
    host.append(review);
  }
  host.append(el("p", "04 / 分層分析與研究結論", "eyebrow"));
  host.append(el("p", d.status === "done" ? "分析完成" : "分析中；取數成功不代表與問題直接相關。", "muted"));
}
function num(n, d = 2) {
  return n == null ? "—" : Number(n).toFixed(d);
}
function renderQuant(host, q) {
  if (!q) return;
  host.append(
    el("h2", "跨市場量化核對"),
    el("p", `${q.price_series_count} 條完整價格序列 · ${q.pair_count} 組共同日期比較`, "muted"),
    el("p", q.method, "muted"),
  );
  if (q.derived_series?.length) {
    host.append(el("h3", "相對價格與息差"));
    host.append(
      table(
        ["計算項目", "最近觀察", "21期變化", "樣本內分位"],
        q.derived_series.map((x) => [
          x.name + " " + x.signals.map((id) => "[" + id + "]").join(" "),
          x.last_date + "：" + num(x.latest, 4),
          num(x.change_21_observations, 4),
          num(x.sample_percentile, 1) + "%（非事件概率）",
        ]),
      ),
    );
  }
  if (q.strongest_pairs?.length) {
    host.append(el("h3", "重複訊號與相關性"));
    host.append(
      el("p", "按絕對相關性展示最高的10組，供識別可能重複的證據；未展示的配對不表示無關。", "muted"),
    );
    host.append(
      table(
        ["訊號配對", "樣本／截止日", "回報相關性", "近21期相關性"],
        q.strongest_pairs
          .slice(0, 10)
          .map((x) => [
            "[" + x.a + "] × [" + x.b + "]",
            x.common_return_intervals + "期／" + x.to,
            num(x.return_correlation),
            num(x.recent_return_correlation),
          ]),
      ),
    );
  }
  if (q.target_pairs?.length) {
    host.append(el("h3", "目標資產對各金融市場"));
    host.append(
      table(
        ["訊號配對", "共同期數／截止日", "回報相關性", "近21期"],
        q.target_pairs.map((x) => [
          "[" + x.a + "] × [" + x.b + "]",
          x.common_return_intervals + "期／" + x.to,
          num(x.return_correlation),
          num(x.recent_return_correlation),
        ]),
      ),
    );
  }
  if (q.rate_change_price_return_pairs?.length) {
    host.append(el("h3", "利率／息差變動與價格回報"));
    host.append(
      el("p", "收益率與息差使用絕對變動，資產使用log回報；共同日期配對，不能解讀為因果。", "muted"),
    );
    host.append(
      table(
        ["訊號配對", "共同期數／截止日", "變動對回報相關性", "近21期"],
        q.rate_change_price_return_pairs.map((x) => [
          "[" + x.a + "] × [" + x.b + "]",
          x.common_return_intervals + "期／" + x.to,
          num(x.change_return_correlation),
          num(x.recent_change_return_correlation),
        ]),
      ),
    );
  }
  paragraphs(host, q.cautions);
}
function renderBaselines(host, sources) {
  for (const source of sources || []) {
    const b = source.data?.terminal_return_baselines;
    if (!b) continue;
    host.append(
      el("h2", "價格事件的統計對照"),
      el("p", source.name + " · " + b.event + " · " + b.calendar_days + " 日"),
      el("p", "樣本日期：" + b.history_start + " 至 " + b.history_end, "muted"),
    );
    host.append(
      table(
        ["歷史窗口", "事件次數／樣本數", "歷史頻率（非預測）"],
        [
          [
            "重疊窗口",
            b.historical_hits + " / " + b.overlapping_historical_windows,
            num(b.overlapping_frequency_pct, 1) + "%",
          ],
          [
            "不重疊窗口",
            b.non_overlapping_hits + " / " + b.non_overlapping_windows,
            num(b.non_overlapping_frequency_pct, 1) + "%",
          ],
        ],
      ),
    );
    host.append(el("h3", "固定波動模型：不同假設下的結果"));
    host.append(
      table(
        ["波動估計樣本", "年化波動", "假設年化漂移", "模型概率"],
        (b.constant_volatility_scenarios || []).map((x) => [
          x.volatility_observations + "期",
          num(x.annualized_volatility_pct, 1) + "%",
          x.assumed_annual_drift_pct + "%",
          num(x.probability_pct, 1) + "%",
        ]),
      ),
    );
    if (b.stress_scenarios?.length) {
      host.append(el("h3", "壓力條件下的模型對照"), el("p", b.stress_method, "muted"));
      host.append(
        table(
          ["假設波動倍數", "年化波動", "假設年化漂移", "條件概率"],
          b.stress_scenarios.map((x) => [
            x.volatility_multiplier_assumption + "倍",
            num(x.annualized_volatility_pct, 1) + "%",
            x.assumed_annual_drift_pct + "%",
            num(x.probability_pct, 1) + "%",
          ]),
        ),
      );
    }
    if (b.walk_forward_baseline) {
      const t = b.walk_forward_baseline;
      host.append(
        el("h3", "只用當時資料的向前測試"),
        el(
          "p",
          t.forecast_count +
            "次固定模型預測，實際事件" +
            t.event_count +
            "次；Brier分數 " +
            num(t.brier_score, 3) +
            "（越低越好）",
        ),
        el("p", "同期歷史頻率基準 Brier：" + num(t.historical_benchmark_brier, 3)),
        el("p", t.benchmark_method || "舊版本未計算此比較。", "muted"),
        el("p", t.limitations, "muted"),
      );
    }
    paragraphs(host, b.limits);
  }
}
