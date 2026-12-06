// Seven-step analysis timeline.
function renderTimeline(job) {
  if (!job.pipeline?.length) return;
  let root = $("#timeline");
  if (!root) {
    root = el("details", undefined, "timeline");
    root.id = "timeline";
    root.append(el("summary"), el("ol"));
    $(".analysis-layout").before(root);
  }
  const done = job.status === "done",
    failed = job.status === "error";
  if (root.dataset.job !== job.id) {
    root.dataset.job = job.id;
    root.open = !done;
    root.querySelector("ol").replaceChildren();
  }
  if (done && root.dataset.status !== "done") root.open = false;
  root.dataset.status = job.status;
  const duration = Math.max(
    0,
    Math.round(
      ((done || failed ? Date.parse(job.completed_at || job.pipeline.at(-1).ended_at) : Date.now()) -
        Date.parse(job.resume_started_at || job.created_at)) /
        1000,
    ),
  );
  const count = (job.sources || []).filter((s) => s.status === "ok").length;
  root.querySelector("summary").textContent =
    (done
      ? reviewState(job).final
        ? "分析完成"
        : "分析完成 · " + reviewState(job).label
      : failed
        ? "分析中斷"
        : "分析進度") +
    " · " +
    Math.floor(duration / 60) +
    " 分 " +
    (duration % 60) +
    " 秒 · " +
    count +
    " 個訊號";
  const titles = [
    "理解問題與規劃訊號",
    "拉取市場數據",
    "計算統計與異常檢查",
    "分析核心訊號",
    "生成一眼結論（草稿）",
    "宏觀背景與核對",
    "完成",
  ];
  const list = root.querySelector("ol");
  for (let i = 1; i <= 7; i++) {
    let li = list.children[i - 1];
    if (!li) {
      li = el("li");
      li.append(el("span", String(i), "timeline-node"));
      const det = el("details");
      const sum = el("summary");
      sum.append(el("strong", titles[i - 1]), el("span", "", "timeline-state"));
      det.append(sum, el("div", undefined, "timeline-detail"));
      li.append(det);
      list.append(li);
    }
    const step = job.pipeline.find((x) => x.index === i);
    let state = step?.status || "waiting";
    const misses = i === 2 ? (job.sources || []).filter((s) => s.status === "error") : [];
    if ((failed && state === "running") || (misses.length && state === "done")) state = "error";
    li.dataset.state = state;
    li.querySelector(".timeline-node").textContent =
      state === "done" ? "✓" : state === "error" ? "!" : String(i);
    let detail =
      state === "waiting"
        ? "等待中"
        : state === "running"
          ? "分析中…"
          : "完成 · " + (step?.seconds ?? 0) + " 秒";
    if (i === 2 && state === "running") detail = "已取得 " + count + "／" + (job.plan?.signals?.length || 0);
    if (i === 3 && job.promotions) detail += " · 升級 " + job.promotions.length + " 個異常訊號";
    if (state === "error")
      detail = misses.length ? misses.length + " 個來源失敗，已略過" : job.error || "此階段未完成";
    li.querySelector(".timeline-state").textContent = detail;
    li.querySelector(".timeline-detail").textContent =
      i === 2
        ? (job.sources || [])
            .map(
              (s) => s.name + "：" + (labels[s.status] || s.status) + (s.error ? "（" + s.error + "）" : ""),
            )
            .join("、")
        : i === 3
          ? (job.promotions || []).map((p) => p.name + "：" + p.reasons.join("；")).join("。")
          : step?.detail || "";
  }
}

$("#download-pdf").onclick = async () => {
  if (!last?.report) return;
  const button = $("#download-pdf"),
    id = last.id,
    title = last.report.title;
  button.disabled = true;
  button.textContent = "正在產生 PDF…";
  try {
    const response = await fetch("/api/pdf/" + encodeURIComponent(id), {
      headers: { "X-Oracle-Token": token },
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || "PDF產生失敗");
    }
    const blob = await response.blob(),
      url = URL.createObjectURL(blob),
      link = el("a");
    link.href = url;
    link.download = (title || "數字先知報告").replace(/[\\/:*?"<>|]/g, "-").slice(0, 100) + ".pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) {
    error(e);
  } finally {
    button.disabled = !last?.report;
    button.textContent = "下載 PDF 報告 ↓";
  }
};
