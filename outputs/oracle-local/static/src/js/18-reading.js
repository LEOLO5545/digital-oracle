// The report opens as a short reading: the answer, why, what argues against it, what would change it.
// Everything else (layers, statistics, scenarios, calculation, timing) folds into one "完整研究" section.
// Built only from fields already in the report and its evidence; nothing new is inferred here.

function readingNumber(r) {
  const a = r.answer, p = r.probability || {};
  if (a) return answerValue(r);
  return p.estimate == null ? "未定" : p.estimate + "%";
}

function readingStatus(r) {
  const p = r.probability || r.answer || {};
  if (/已實現/.test(p.kind || "")) return "已發生，由每日價格核實";
  const conf = p.confidence ? "信心" + p.confidence : "";
  const range = p.range && p.range[0] !== p.range[1] ? "合理範圍 " + p.range[0] + "–" + p.range[1] + answerUnit(r) : "";
  return [range, conf].filter(Boolean).join("，");
}

function readingList(title, items, tone) {
  const part = el("section", undefined, "reading-points " + tone);
  part.append(el("h3", title));
  const list = el("ul");
  for (const item of items) {
    const li = cited("li", firstSentence(item));
    li.title = String(item).replace(/\[[a-z][a-z0-9_]*\]/g, "");
    list.append(li);
  }
  part.append(list);
  return part;
}

function readingLadder(found) {
  const o = found.outlook;
  const part = el("section", undefined, "reading-ladder");
  part.append(
    el("h3", "價位分佈"),
    el(
      "p",
      "由 " + o.reference_close.date + " 收市 " + priceLevel(o.reference_close.close) + " 計至 " + o.end_date + "：期末高於現價的機會約 " +
        pct(o.finish_higher_model_pct) + "，八成機會落在 " + priceLevel(o.model_quantiles["10"]) + " 至 " + priceLevel(o.model_quantiles["90"]) + "。",
      "reading-note",
    ),
  );
  const rows = el("div", undefined, "ladder-rows");
  const ordered = [...o.ladder].sort((a, b) => b.change_pct - a.change_pct);
  for (const x of ordered) {
    const row = el("div", undefined, "ladder-row " + (x.change_pct > 0 ? "up" : "down"));
    const label = el("div", undefined, "ladder-label");
    label.append(el("strong", (x.change_pct > 0 ? "升 " : "跌 ") + Math.abs(x.change_pct) + "%"), el("span", priceLevel(x.level)));
    const bars = el("div", undefined, "ladder-bars");
    const touch = el("span", undefined, "bar touch");
    touch.style.setProperty("--w", Math.min(100, x.touch_model_pct || 0) + "%");
    const finish = el("span", undefined, "bar finish");
    finish.style.setProperty("--w", Math.min(100, x.finish_beyond_model_pct || 0) + "%");
    bars.append(touch, finish);
    const nums = el("div", undefined, "ladder-nums");
    nums.append(el("span", pct(x.touch_model_pct), "n-touch"), el("span", pct(x.finish_beyond_model_pct), "n-finish"));
    row.append(label, bars, nums);
    rows.append(row);
  }
  part.append(rows);
  const key = el("p", undefined, "ladder-key");
  key.append(el("span", "期間曾觸及", "k-touch"), el("span", "到期仍超越", "k-finish"));
  part.append(key);
  return part;
}

function readingMonitors(r) {
  const items = (r.monitor || []).slice(0, 3);
  if (!items.length) return null;
  const part = el("section", undefined, "reading-watch");
  part.append(el("h3", "甚麼會改變這個答案"));
  const list = el("dl");
  for (const m of items) {
    list.append(cited("dt", signalLabel(m.signal)), cited("dd", m.trigger + (m.meaning ? "：" + firstSentence(m.meaning) : "")));
  }
  part.append(list);
  return part;
}

function buildReading(r) {
  const card = el("div", undefined, "reading");
  const question = last?.question || "";
  if (question) card.append(el("p", "你問：" + question, "reading-question"));

  const review = reviewState(last);
  const dw = last?.data_warnings;
  const issues = dw?.items?.length ? dw.items : review.findings.map((f) => (f.location ? fieldNames(f.location) + "：" : "") + f.problem);
  let alert = null;
  if (issues.length) {
    alert = el("details", undefined, "reading-alert");
    const line = el("summary");
    line.append(
      el("strong", dw?.items?.length ? "這份報告用到有問題的數據" : "這個答案未通過核對"),
      el("span", issues.length + " 項意見，數字未定稿"),
    );
    alert.append(line);
    for (const t of issues) alert.append(el("p", t));
    if (dw?.items?.length) {
      const redo = el("button", "用修正後數據重新計算", "quiet");
      redo.type = "button";
      redo.title = "重新取得受影響數據並重寫報告，會使用 Codex 用量";
      redo.onclick = () => launch("/api/resume", { id: last.id });
      alert.append(redo);
    }
  } else if (!review.final) {
    card.append(el("p", review.label + "，內容仍可能更新。", "reading-draft"));
  }

  const head = el("div", undefined, "reading-head");
  head.append(el("strong", readingNumber(r), "reading-number"), el("span", readingStatus(r), "reading-status"));
  const answer = cited("p", r.headline_summary || firstSentence(r.conclusion));
  answer.className = "reading-answer";
  card.append(head, answer);
  if (alert) card.append(alert);

  const bench = !r.answer && r.probability?.estimate != null ? dataBenchmark(last) : null;
  if (bench) {
    const diff = r.probability.estimate - bench.value;
    card.append(
      el(
        "p",
        "純數據基準 " + pct(bench.value) + "（" + bench.label + "）。" +
          (Math.abs(diff) < 1 ? "研究估計與基準相若。" : "研究估計" + (diff > 0 ? "高" : "低") + "於基準 " + Math.abs(diff).toFixed(1) + " 個百分點，原因見下文。"),
        "reading-bench",
      ),
    );
  }

  const support = summaryItems(r.analysis?.agreement), against = summaryItems(r.analysis?.divergence);
  if (support.length || against.length) {
    const why = el("div", undefined, "reading-why");
    if (support.length) why.append(readingList("為甚麼", support, "support"));
    if (against.length) why.append(readingList("要留意的反證", against, "against"));
    card.append(why);
  }

  const found = priceOutlook(last);
  if (found) card.append(readingLadder(found));
  const watch = readingMonitors(r);
  if (watch) card.append(watch);
  return card;
}

function foldResearch(r) {
  const result = $("#result"), summary = $("#quick-summary");
  if (!result || !summary) return;
  let fold = $("#deep-dive");
  if (!fold) {
    fold = el("details", undefined, "deep-dive");
    fold.id = "deep-dive";
    fold.append(el("summary"));
    summary.after(fold);
    fold.append($("#research-metrics"), $("#answer"));
  }
  const layers = r.layers?.length || 0, signals = (last?.sources || []).filter((s) => s.status === "ok").length;
  const sum = fold.querySelector("summary");
  sum.replaceChildren(
    el("strong", "查看完整研究"),
    el("span", layers + " 個分析層、" + signals + " 個市場訊號，連同情境、計算過程和資料限制"),
  );
}

{
  const draw = renderSummary;
  renderSummary = function (r) {
    draw(r);
    const box = $("#quick-summary");
    if (!box) return;
    box.classList.add("has-reading");
    box.replaceChildren(buildReading(r));
    foldResearch(r);
  };
}
