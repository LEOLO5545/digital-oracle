// Report metrics, outline navigation and revision history around the report.
// Navigation and coverage describe the loaded report, never illustrative market data.
function decorateReport(report) {
  requestAnimationFrame(() => {
    tidyNumbers($("#answer"));
    tidyNumbers($("#quick-summary"));
  });
  const metrics = $("#research-metrics");
  metrics.replaceChildren();
  const measures = [
    [report.layers.length, "分析層次"],
    [(last.sources || []).filter((s) => s.status === "ok").length, "已取得訊號"],
  ];
  if (last.quantitative?.pair_count != null) measures.push([last.quantitative.pair_count, "共同日期比較"]);
  for (const [value, label] of measures) {
    const group = el("div");
    group.append(el("strong", String(value)), el("span", label));
    metrics.append(group);
  }
  const value = $(".probability-value");
  if (value)
    value.replaceChildren(
      el(
        "small",
        report.answer?.direction_only
          ? "方向判斷"
          : report.answer?.type === "numeric_forecast"
            ? "預測水平"
            : report.answer
              ? "研究判斷"
              : "初步估計",
      ),
      document.createTextNode(answerValue(report)),
    );
  const outline = $("#report-outline");
  outline.replaceChildren(el("p", "研究導覽 / CONTENTS"));
  const entries = [
    ["研究摘要", "result"],
    ...report.layers.map((layer, i) => [layer.title, "report-layer-" + i]),
    ["答案與依據", "report-conclusion"],
    ["情境與子結論", "report-scenarios"],
    ["監察指標", "report-monitor"],
  ];
  for (const [label, id] of entries) {
    const link = el("a", label);
    link.href = "#" + id;
    link.onclick = () => {
      const target = document.getElementById(id);
      if (target?.tagName === "DETAILS") target.open = true;
    };
    outline.append(link);
  }
  outlineObserver?.disconnect();
  const links = [...outline.querySelectorAll("a")];
  outlineObserver = new IntersectionObserver(
    (items) => {
      for (const entry of items) {
        if (entry.isIntersecting) {
          for (const link of links) {
            if (link.hash === "#" + entry.target.id) link.setAttribute("aria-current", "location");
            else link.removeAttribute("aria-current");
          }
        }
      }
    },
    { rootMargin: "-5% 0px -65% 0px", threshold: 0 },
  );
  for (const [, id] of entries) {
    const target = document.getElementById(id);
    if (target) outlineObserver.observe(target);
  }
}
