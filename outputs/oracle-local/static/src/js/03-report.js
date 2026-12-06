// Full research report body (layers, cross analysis, scenarios, monitoring).
function renderReport(r) {
  const host = $("#answer");
  host.replaceChildren();
  $("#report-title").textContent = r.title;
  renderSummary(r);
  if (last?.preview) {
    const pending = el(
      "p",
      last.status === "error"
        ? "分析已中斷 · 已完成草稿保留，可接續核對。這不是最終版。"
        : "草稿已完成 · 內容核對／修正中。這不是最終版，預測與文字仍可能更新。",
      "audit-note",
    );
    $("#quick-summary").prepend(pending);
  }
  const findings = last?.quality_audit?.qualitative_audit?.findings;
  if (findings?.length) {
    const review = el("details", undefined, "audit-note");
    review.append(el("summary", "這份報告有 " + findings.length + " 項尚未解決的核對意見"));
    for (const f of findings)
      review.append(el("h4", fieldNames(f.location)), el("p", f.problem), el("p", "修正方向：" + f.fix));
    host.append(review);
  }
  if (last?.revisions?.length) {
    const history = el("details", undefined, "revision-history");
    history.append(el("summary", "修訂紀錄 · 原稿與核對意見"));
    for (const item of last.revisions) {
      for (const f of item.audit?.findings || [])
        history.append(el("p", fieldNames(f.location) + "：" + f.problem + "；" + f.fix));
      const draft = el("details");
      draft.append(
        el("summary", "查閱完整原稿 JSON"),
        el("pre", JSON.stringify(item.original_report, null, 2)),
      );
      history.append(draft);
    }
    host.append(history);
  }
  const nav = el("nav", undefined, "report-nav");
  for (const [label, id] of [
    ["查看答案", "report-conclusion"],
    ["情境與子結論", "report-scenarios"],
    ["監察指標", "report-monitor"],
  ]) {
    const a = el("a", label);
    a.href = "#" + id;
    a.setAttribute("aria-label", label);
    nav.append(a);
  }
  host.append(nav);
  const p = r.answer || r.probability,
    card = el("section", undefined, "probability-card");
  card.id = "report-conclusion";
  card.append(
    el("p", p.kind + " · 信心：" + p.confidence, "eyebrow"),
    el("strong", answerValue(r), "probability-value"),
    el("h3", p.target || p.event),
    el(
      "p",
      p.range
        ? (p.calculation ? "替代假設範圍 " : p.kind.includes("示例") ? "參數演算範圍 " : "合理範圍 ") +
            p.range[0] +
            "–" +
            p.range[1] +
            answerUnit(r)
        : "",
      "muted",
    ),
    el("p", p.horizon, "muted"),
  );
  host.append(el("h2", "數據摘要"), el("p", r.coverage, "muted"));
  if (r.coverage_analysis) host.append(el("p", r.coverage_analysis, "muted"));
  for (const [index, layer] of r.layers.entries()) {
    const section = el("details", undefined, "layer");
    section.id = "report-layer-" + index;
    const heading = el("h3");
    heading.append(
      el("span", String(index + 1).padStart(2, "0"), "layer-number"),
      document.createTextNode(layer.title.replace(/^[一二三四五六七八九十]+[、．.：:]\s*/, "")),
    );
    const toggle = el("summary");
    toggle.append(heading);
    if (layer.summary) toggle.append(el("p", layer.summary, "layer-summary"));
    section.append(toggle);
    if (layer.horizon)
      section.append(el("p", "時間層：" + layer.horizon + " ｜ 權重判斷：" + layer.weight, "muted"));
    // Background rows carry numbers only; a three-column table of dashes is noise, so list them.
    const numbersOnly = layer.rows.every((x) => !String(x.interpretation || "").trim() && !String(x.caveat || "").trim());
    if (numbersOnly) {
      const list = el("ul", undefined, "signal-list");
      for (const x of layer.rows) {
        const item = cited("li", "[" + x.signal_id + "]");
        item.append(el("span", (x.promotion_reasons?.length ? "因異常升級：" + x.promotion_reasons.join("；") + "｜" : "") + x.observation, "signal-observation"));
        list.append(item);
      }
      section.append(list);
      host.append(section);
      continue;
    }
    section.append(
      table(
        ["訊號 / 日期與數據", "市場反映甚麼", "限制與其他解釋"],
        layer.rows.map((x) => [
          "[" +
            x.signal_id +
            "]\n" +
            (x.promotion_reasons?.length ? "因異常升級：" + x.promotion_reasons.join("；") + "\n" : "") +
            x.observation,
          x.interpretation,
          x.caveat,
        ]),
      ),
    );
    host.append(section);
  }
  renderBaselines(host, last?.sources);
  renderQuant(host, last?.quantitative);
  host.append(el("h2", "交叉分析"));
  for (const [key, title] of [
    ["agreement", "共振訊號"],
    ["divergence", "關鍵分歧"],
    ["time_horizons", "時間分層"],
  ]) {
    host.append(el("h3", title));
    const shown =
        key === "time_horizons"
          ? []
          : summaryItems(r.analysis[key]).filter((x) => String(firstSentence(x)).trim() === String(x).trim()),
      rest = (r.analysis[key] || []).filter((x) => !shown.includes(x));
    if (shown.length)
      host.append(el("p", "上方「一眼結論」已列出其中 " + shown.length + " 項，此處不再重複。", "muted"));
    paragraphs(host, rest);
  }
  host.append(el("h2", "綜合判斷"), el("p", r.conclusion, "conclusion"), card);
  const advanced = el("details", undefined, "advanced");
  advanced.append(el("summary", r.answer ? "進階：答案如何推算" : "進階：機率如何推算"), cited("p", p.basis));
  if (p.assumptions) {
    advanced.append(el("h3", "估計依賴的假設"));
    paragraphs(advanced, p.assumptions);
  }
  if (p.sensitivity) {
    advanced.append(el("h3", "換一個假設，答案會怎樣變？"));
    advanced.append(el("p", "以下為分析假設下的敏感度比較，並非回測結果。", "muted"));
    advanced.append(
      table(
        ["替代情況", "初步估計", "原因"],
        p.sensitivity.map((s) => [
          s.case,
          s.estimate == null ? "移除後失去量化基礎" : s.estimate + answerUnit(r),
          s.reason,
        ]),
      ),
    );
  }
  if (p.calculation?.method === "conditional_bridge") {
    const c = p.calculation;
    advanced.append(
      el("h3", "研究估計的計算紀錄"),
      el("p", "以下參數由研究模型根據證據選定，中心數字由程式重算；未經回測校準。", "muted"),
      table(
        ["項目", "數值", "依據"],
        [
          ["基準事件的機率", c.baseline_pct + "%", c.baseline_event + "：" + c.baseline_reason],
          ["基準事件發生時，目標發生的估計", c.target_given_baseline_pct + "%", c.conditional_reason],
          [
            "基準事件未發生時，目標仍發生的估計",
            c.target_without_baseline_pct + "%",
            "補足不同事件定義及期限的情境",
          ],
        ],
      ),
      el("p", c.formula + " → " + p.estimate + "%"),
      table(
        ["分析渠道", "方向", "判斷理由"],
        (c.channels || []).map((x) => [x.name, x.effect, x.reason]),
      ),
    );
  }
  if (p.calculation?.method === "baseline_adjustments") {
    const c = p.calculation;
    advanced.append(
      el("h3", "預測水平的計算紀錄"),
      el("p", c.baseline_reason),
      table(
        ["項目", "水平或調整", "依據"],
        [
          [
            "歷史基準",
            c.baseline_value + p.unit,
            (c.baseline_period || "") + " [" + c.baseline.signal_id + "]",
          ],
          ...c.adjustments.map((x) => [
            x.name,
            (x.delta >= 0 ? "+" : "") + x.delta + (p.unit === "%" ? " 個百分點" : p.unit),
            x.reason,
          ]),
        ],
      ),
      el("p", c.formula + " → " + p.estimate + p.unit),
    );
  }
  host.append(advanced);
  const scenariosTitle = el("h2", r.answer ? "替代情境" : "情境與機率");
  scenariosTitle.id = "report-scenarios";
  host.append(scenariosTitle);
  host.append(
    table(
      ["情境", r.answer ? "預測水平／條件" : "概率", "依據", "觸發條件"],
      r.scenarios.map((s) => [
        s.name,
        r.answer
          ? s.estimate != null
            ? s.estimate + (s.unit || p.unit)
            : "條件判斷"
          : s.probability === null
            ? "未量化"
            : s.probability + "%",
        s.basis,
        s.trigger,
      ]),
    ),
  );
  if (r.sub_conclusions) {
    host.append(el("h3", "子結論"));
    host.append(
      table(
        ["維度", "判斷", "信心程度", "支持與反對訊號"],
        r.sub_conclusions.map((s) => [s.dimension, s.judgment, s.confidence, s.evidence]),
      ),
    );
  }
  host.append(el("h3", "核心邏輯鏈"));
  paragraphs(host, r.logic_chain);
  const monitorTitle = el("h2", "需要監察的變化");
  monitorTitle.id = "report-monitor";
  host.append(monitorTitle);
  host.append(
    table(
      ["訊號", "目前觀察", "觸發條件", "含意"],
      r.monitor.map((m) => [signalLabel(m.signal), m.current, m.trigger, m.meaning]),
    ),
  );
  host.append(el("h3", "資料限制"));
  paragraphs(host, [...new Set([...(r.limitations || []), p.limitations].filter(Boolean))]);
  renderTiming(host, last?.timing || r.timing);
  decorateReport(r);
}
