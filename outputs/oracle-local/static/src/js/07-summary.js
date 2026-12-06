// Plain-language helpers, the one-glance summary, review state and timing table.
new IntersectionObserver(
  (entries) => {
    for (const entry of entries) $(".back-top").hidden = entry.isIntersecting;
  },
  { threshold: 0 },
).observe($(".intro"));

function firstSentence(text) {
  return String(text || "").split(/(?<=[。！？])\s*/)[0];
}
function signalLabel(value) {
  return (last?.sources || []).some((s) => s.id === value) ? "[" + value + "]" : value;
}
function answerUnit(r) {
  return r.answer?.unit ?? "%";
}
function summaryItems(items) {
  return (items || []).filter((x) => !/(不能算兩票|不能重複|不可重複|同業共同因素)/.test(x)).slice(0, 2);
}
function shortQuestion(q) {
  q = String(q || "")
    .split(/[？?。]/)[0]
    .trim();
  return q ? "「" + (q.length > 36 ? q.slice(0, 36) + "…" : q) + "」" : "上一份分析";
}
// Readers need two decimals at most; full-precision values stay in the JSON download.
function tidyNumber(text) {
  return String(text).replace(/(^|[^\d.])(\d+)\.(\d{3,})(?![\d.])/g, (m, pre, i, f) => {
    const v = Number(i + "." + f);
    const out = Math.abs(v) >= 0.1 ? String(Number(v.toFixed(2))) : String(Number(v.toPrecision(2)));
    return pre + out;
  });
}
function tidyNumbers(root) {
  if (!root) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    if (/\d\.\d{3}|恆[生指科]/.test(n.nodeValue))
      n.nodeValue = tidyNumber(n.nodeValue).replace(/恆(?=[生指科])/g, "恒");
  }
}
// Audit findings name report fields (answer.horizon, scenarios…); readers need plain words.
const FIELD_NAMES = [
  [/headline_summary/g, "一眼結論"],
  [/sub_conclusions(\[\d+\])?(\.\w+)?/g, "子結論"],
  [/logic_chain(\[\d+\])?/g, "邏輯鏈"],
  [/(answer|probability)\.calculation(\.\w+)?/g, "計算過程"],
  [/(answer|probability)\.horizon/g, "期限"],
  [/(answer|probability)\.(estimate|range)/g, "估計數字"],
  [/(answer|probability)\.sensitivity/g, "敏感度"],
  [/(answer|probability)\.basis/g, "依據"],
  [/(answer|probability)(\.\w+)?/g, "答案"],
  [/scenarios(\[\d+\])?(\.\w+)?/g, "情境"],
  [/monitor(\[\d+\])?(\.\w+)?/g, "監察指標"],
  [/conclusion/g, "綜合判斷"],
];
function fieldNames(location) {
  let text = String(location || "");
  for (const [pattern, name] of FIELD_NAMES) text = text.replace(pattern, name);
  return [...new Set(text.split(/[、,，]\s*/).map((x) => x.trim()).filter(Boolean))].join("、");
}
function reviewState(job) {
  const qa = job?.quality_audit,
    findings = qa?.qualitative_audit?.findings || [];
  if (!job || job.preview || job.status === "running")
    return { final: false, label: "待核對草稿", findings: [] };
  if (qa?.passed === false) return { final: false, label: "未通過核對", findings };
  if (job.data_warnings?.items?.length)
    return { final: false, label: "有數據警告，待重新計算", findings: [] };
  return { final: true, label: "最終版（已核對）", findings: [] };
}
function answerValue(r) {
  const a = r.answer;
  if (a) {
    if (a.type === "numeric_forecast" && a.estimate == null)
      return String(a.text || "未能量化").split(/[；;。]/)[0];
    if (a.type === "numeric_forecast")
      return (a.unit === "%" && Number.isInteger(a.estimate) ? a.estimate.toFixed(1) : a.estimate) + a.unit;
    if (a.type === "binary") return a.decision ? "是" : "否";
    return a.text;
  }
  const p = r.probability || {};
  return p.estimate == null ? "未選定中心" : p.estimate + "%";
}
function renderSummary(r) {
  let box = $("#quick-summary");
  if (!box) {
    box = el("section", undefined, "quick-summary");
    box.id = "quick-summary";
    $("#research-metrics").after(box);
  }
  box.replaceChildren();
  const p = r.answer || r.probability || {},
    top = el("div", undefined, "summary-top");
  const review = reviewState(last);
  top.dataset.review = review.final ? "final" : "pending";
  top.append(
    el("p", review.label + " · 一眼結論", "eyebrow"),
    el("strong", answerValue(r), "summary-number"),
    el(
      "p",
      (p.range ? p.range.join("–") + answerUnit(r) + " · " : "") + (p.horizon || "期限未提供"),
      "summary-range",
    ),
  );
  if (!r.answer && p.estimate == null && p.range) top.append(el("p", "參數情境包絡 · 沒有優先中心", "muted"));
  box.append(top);
  const dw = last?.data_warnings;
  if (dw?.items?.length) {
    const warn = el("div", undefined, "review-warning data-warning");
    warn.append(el("strong", "數據警告 · " + (dw.title || "此報告用到有問題的數據")));
    for (const t of dw.items) warn.append(el("p", t));
    const redo = el("button", "以修正後數據重新計算 ↻", "quiet");
    redo.type = "button";
    redo.title = "重新取得受影響數據並重寫報告，會使用 Codex 用量";
    redo.onclick = () => launch("/api/resume", { id: last.id });
    warn.append(redo);
    box.append(warn);
  }
  if (review.findings.length) {
    const warn = el("div", undefined, "review-warning");
    warn.append(el("strong", "核對異議 · 以下數字未定稿"));
    for (const f of review.findings.slice(0, 4))
      warn.append(el("p", (f.location ? fieldNames(f.location) + "：" : "") + f.problem));
    box.append(warn);
  }
  box.append(
    cited("blockquote", r.headline_summary || firstSentence(r.conclusion)),
    el("p", (p.kind || "") + " · 信心：" + (p.confidence || "未提供"), "muted"),
  );
  const grid = el("div", undefined, "summary-signals");
  for (const [label, items] of [
    ["主要支持", r.analysis?.agreement],
    ["主要反證／分歧", r.analysis?.divergence],
  ]) {
    const part = el("div");
    part.append(el("h3", label));
    for (const item of summaryItems(items)) {
      const line = cited("p", firstSentence(item));
      line.title = String(item).replace(/\[[a-z][a-z0-9_]*\]/g, "");
      part.append(line);
    }
    grid.append(part);
  }
  box.append(grid);
  const m = r.monitor?.[0];
  if (m) box.append(cited("p", "首要監察：" + signalLabel(m.signal) + " · 觸發門檻：" + m.trigger));
}

function expandCitationRanges(text) {
  return text.replace(/\[([a-z][a-z0-9_]*?)(\d+)至\1(\d+)\]/g, (match, prefix, start, end) => {
    const a = Number(start),
      b = Number(end);
    if (b < a || b - a >= 40) return match;
    const ids = Array.from(
      { length: b - a + 1 },
      (_, i) => prefix + String(a + i).padStart(start.length, "0"),
    );
    return ids.every((id) => (last?.sources || []).some((s) => s.id === id))
      ? ids.map((id) => "[" + id + "]").join(" ")
      : match;
  });
}

function renderTiming(host, timing) {
  if (!timing) return;
  const box = el("details", undefined, "advanced");
  box.append(el("summary", "分析耗時"));
  const names = {
    signal_planning: "規劃訊號",
    data_collection: "並行取數",
    statistics: "統計計算",
    liquidity_anchor: "流動性與期限核對",
    prompt_assembly: "組合模型輸入",
  };
  const entries = [...(timing.stages || []), ...(timing.models || [])].sort((a, b) =>
    a.started_at.localeCompare(b.started_at),
  );
  box.append(
    table(
      ["階段", "耗時（秒）", "輸入字元", "輸出字元"],
      entries.map((x) => [
        names[x.name] || x.name,
        x.seconds,
        x.input_characters ?? "—",
        x.output_characters ?? "—",
      ]),
    ),
  );
  box.append(el("p", "字數按 Unicode 字元計算；並行來源耗時不可相加當作總耗時。", "muted"));
  for (const m of timing.models || []) {
    if (m.components)
      box.append(
        el(
          "p",
          m.name +
            "：" +
            Object.entries(m.components)
              .map(([k, v]) => k + " " + v)
              .join("；"),
          "muted",
        ),
      );
  }
  box.append(
    table(
      ["來源", "耗時（秒）", "重試", "狀態"],
      (timing.providers || []).map((x) => [
        x.signal_id + " · " + x.name,
        x.seconds,
        x.retry ? "是" : "否",
        x.timed_out ? "逾時" : x.status === "ok" ? "已完成" : "失敗",
      ]),
    ),
  );
  host.append(box);
}
