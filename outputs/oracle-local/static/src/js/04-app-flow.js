// Rendering a job, polling progress, launching/resuming/cancelling, and start-up.
function render(d) {
  last = d;
  $("#download-pdf").disabled = !d.report;
  renderPlan(d);
  renderTimeline(d);
  $("#result").hidden = false;
  $("#empty").hidden = true;
  $("#result-question").textContent = d.question;
  $("#report-title").textContent = d.report?.title || d.question;
  $("#result-time").textContent =
    "取數／分析開始於 " +
    time(d.created_at) +
    " HKT" +
    (d.revision_note
      ? " ｜ " + d.revision_note
      : Array.isArray(d.revision_notes)
        ? " ｜ " + d.revision_notes.join("；")
        : "");
  if (d.report) renderReport(d.report);
  else $("#answer").replaceChildren(...(d.answer || "").split(/\n\s*\n/).map((p) => el("p", p)));
  const box = $("#evidence");
  box.replaceChildren();
  for (const s of d.sources || []) {
    const det = el("details", undefined, "evidence"),
      sum = el("summary");
    det.id = "evidence-" + s.id;
    sum.append(el("span", "[" + s.id + "] " + s.name), badge(s.status));
    det.append(
      sum,
      el(
        "p",
        "抓取時間：" + time(s.checked_at) + (s.cache_hit ? "（重用30分鐘內快取，保留原抓取時間）" : ""),
        "muted",
      ),
    );
    if (s.quality) {
      det.append(
        el(
          "p",
          "觀察日期：" +
            (s.quality.observation_date || "未提供／依各合約資料") +
            (s.quality.age_days != null ? " · 相距 " + s.quality.age_days + " 日" : ""),
          "muted",
        ),
      );
      paragraphs(det, s.quality.notes);
    }
    if (s.url && s.url.startsWith("https://")) {
      const a = el("a", "前往來源 ↗");
      a.href = s.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      det.append(a);
    }
    const links = Array.isArray(s.data)
      ? s.data
          .filter((x) => x?.url?.startsWith("https://"))
          .map((x) => ({ url: x.url, title: x.title || x.url }))
      : s.data?.url?.startsWith("https://")
        ? [{ url: s.data.url, title: s.data.name || s.data.series || "具體資料序列" }]
        : [];
    for (const link of links.slice(0, 6)) {
      const p = el("p"),
        a = el("a", link.title + " ↗");
      a.href = link.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      p.append(a);
      det.append(p);
    }
    det.append(el("pre", JSON.stringify(s.data || { error: s.error }, null, 2)));
    box.append(det);
  }
}
async function poll() {
  try {
    const d = await api("/api/jobs/" + current + "?brief=1");
    pollFailures = 0;
    $("#error").hidden = true;
    renderPlan(d);
    renderTimeline(d);
    if (d.created_at) start = Date.parse(d.resume_started_at || d.created_at);
    $("#stage").textContent = d.stage
      .replace("根據核對意見修正報告（最多一次）", "草稿已完成 · 修正中（1/1）")
      .replace("核對市場證據與報告內容", "草稿已完成 · 核對內容")
      .replace("複核修正版", "修正已完成 · 最後複核");
    $("#elapsed").textContent =
      "總計 " +
      Math.floor((Date.now() - start) / 1000) +
      " 秒" +
      (d.model_phase_started_at
        ? " · 本階段 " +
          Math.max(0, Math.floor((Date.now() - Date.parse(d.model_phase_started_at)) / 1000)) +
          " 秒"
        : "");
    $("#progress-sources").replaceChildren(
      ...(d.sources || []).map((s) => {
        const b = badge(s.status);
        b.textContent = s.name + " · " + labels[s.status];
        return b;
      }),
    );
    if (d.status === "running") {
      if (d.generated_report && previewKey !== "draft-" + (d.draft_revision || 0)) {
        const full = await api("/api/jobs/" + current);
        render({ ...full, report: full.generated_report, preview: true });
        previewKey = "draft-" + (d.draft_revision || 0);
      } else if (!d.generated_report && d.quantitative) {
        const key = d.sources.length + ":" + d.quantitative.pair_count;
        if (key !== previewKey) {
          previewKey = key;
          $("#result").hidden = false;
          $("#result-question").textContent = d.question;
          $("#report-title").textContent = "市場訊號已取得";
          $("#result-time").textContent = "數據已取得，完整判斷及預測仍在分析中";
          $("#answer").replaceChildren();
          renderQuant($("#answer"), d.quantitative);
          $("#evidence").replaceChildren();
        }
      }
      timer = setTimeout(poll, 1500);
      return;
    }
    timer = null;
    busy(false);
    sessionStorage.removeItem("oracleJob");
    if (d.status === "error") {
      const resumable = !d.no_market_data && !!d.plan && (d.sources || []).some((s) => s.status === "ok"),
        msg = d.error || "分析未完成";
      error(
        new Error(
          resumable && !/已保存/.test(msg)
            ? msg.replace(/[。．.]\s*$/, "") + "；已取得的數據已保存，可直接接續報告。"
            : msg,
        ),
      );
      if (d.generated_report || d.report || d.sources?.length) {
        render({ ...d, report: d.report || d.generated_report, preview: true });
        if (!d.report && !d.generated_report) {
          $("#report-title").textContent = resumable ? "數據已保存，報告尚未完成" : "分析未完成";
          $("#answer").replaceChildren();
          renderQuant($("#answer"), d.quantitative);
        }
      }
      if (resumable) {
        $("#resume").dataset.job = d.id;
        $("#resume").title = d.question || "";
        $("#resume").hidden = false;
      }
    } else render(d);
    await status();
    await history();
  } catch (e) {
    if (e.status && e.status < 500) {
      timer = null;
      busy(false);
      error(e);
      return;
    }
    pollFailures++;
    error(
      new Error(
        "進度連線暫時中斷，正在重新連線（" + pollFailures + "）；分析可能仍在伺服器運行，已顯示內容會保留。",
      ),
    );
    timer = setTimeout(poll, Math.min(10000, 1500 * pollFailures));
  }
}
async function launch(path, body) {
  $("#error").hidden = true;
  $("#resume").hidden = true;
  $("#result").hidden = true;
  last = null;
  $("#quick-summary")?.remove();
  previewKey = "";
  outlineObserver?.disconnect();
  $("#report-outline").replaceChildren();
  $("#research-metrics").replaceChildren();
  $("#pipeline").hidden = false;
  $("#plan").replaceChildren();
  busy(true);
  start = Date.now();
  $("#stage").textContent = "準備中";
  $("#progress-sources").replaceChildren();
  try {
    const d = await api(path, body);
    current = d.id;
    sessionStorage.setItem("oracleJob", JSON.stringify({ id: current, start }));
    poll();
  } catch (e) {
    busy(false);
    error(e);
  }
}
$("#ask").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("#question").value.trim();
  if (q.length < 3) return error(new Error("請輸入至少三個字。"));
  launch("/api/ask", { question: q });
});
for (const b of document.querySelectorAll("[data-q]"))
  b.onclick = () => {
    $("#question").value = b.dataset.q;
    $("#question").focus();
  };
$("#resume").onclick = () => launch("/api/resume", { id: $("#resume").dataset.job });
$("#check").onclick = () => launch("/api/check", {});
$("#download").onclick = () => {
  if (!last) return;
  const blob = new Blob([JSON.stringify(last, null, 2)], { type: "application/json;charset=utf-8" }),
    u = URL.createObjectURL(blob),
    a = el("a");
  a.href = u;
  a.download = "oracle-analysis.json";
  a.click();
  URL.revokeObjectURL(u);
};
$("#save-key").onclick = async () => {
  const b = $("#save-key");
  b.disabled = true;
  $("#key-result").textContent = "驗證中…";
  try {
    const d = await api("/api/key", { key: $("#key").value });
    $("#key").value = "";
    $("#key-result").textContent = d.message;
    await status();
  } catch (e) {
    $("#key-result").textContent = e.message;
  } finally {
    b.disabled = false;
  }
};
(async () => {
  const state = await status();
  await history();
  try {
    const saved = state?.active_job ? { id: state.active_job, start: Date.now() } : null;
    if (saved) {
      current = saved.id;
      start = saved.start;
      busy(true);
      poll();
    } else {
      sessionStorage.removeItem("oracleJob");
      const d = await api("/api/last");
      if (d.answer) {
        render(d);
        if (location.hash === "#result") $("#result").scrollIntoView();
      }
      const recovery = await api("/api/recoverable");
      if (recovery.id) {
        $("#resume").dataset.job = recovery.id;
        $("#resume").hidden = false;
        $("#resume").title = recovery.question;
      }
    }
  } catch (e) {
    error(e);
  }
})();
