// Report navigation, timeline states, resume notice, input validation.
// Round 3 (UAT fixes): report navigation, honest timeline states, resume notice, input validation.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const title = $("#report-title");
  title.tabIndex = -1;
  function goToReport() {
    const r = $("#result");
    if (r.hidden) return;
    r.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    setTimeout(() => title.focus({ preventScroll: true }), reduce ? 0 : 500);
  }
  // 1. Opening a saved report takes the reader to it (it renders far above the history list).
  let jump = false;
  document.addEventListener(
    "click",
    (e) => {
      if (e.target.closest?.(".history-entry")) jump = true;
    },
    true,
  );
  new MutationObserver(() => {
    if (jump) {
      jump = false;
      requestAnimationFrame(goToReport);
    }
  }).observe(title, { childList: true, characterData: true, subtree: true });
  // 5. Shortcuts to the current report, shown only while one is loaded.
  const nav = $("#nav-report"),
    chip = $("#jump-report");
  function syncShortcuts() {
    const has = !$("#result").hidden && !!last?.report;
    nav.hidden = !has;
    chip.hidden = !has;
    if (has) chip.querySelector("span").textContent = last.report.title || last.question || "";
  }
  for (const a of [nav, chip])
    a.addEventListener("click", (e) => {
      e.preventDefault();
      goToReport();
    });
  new MutationObserver(syncShortcuts).observe($("#result"), {
    attributes: true,
    attributeFilter: ["hidden"],
  });
  new MutationObserver(syncShortcuts).observe(title, { childList: true, characterData: true, subtree: true });
  // 2. Timeline: steps absent from a finished job were reused, not waiting; round the durations.
  const human = (s) => {
    if (s == null || !isFinite(s)) return "";
    if (s < 1) return "<1 秒";
    s = Math.round(s);
    return s < 60 ? s + " 秒" : Math.floor(s / 60) + " 分 " + (s % 60) + " 秒";
  };
  const prevTimeline = renderTimeline;
  renderTimeline = function (job) {
    prevTimeline(job);
    const root = $("#timeline");
    if (!root || !job.pipeline) return;
    const finished = job.status === "done" || job.status === "error";
    root.querySelectorAll("ol>li").forEach((li, i) => {
      const step = job.pipeline.find((x) => x.index === i + 1),
        state = li.querySelector(".timeline-state"),
        node = li.querySelector(".timeline-node");
      const first = job.pipeline.length ? Math.min(...job.pipeline.map((p) => p.index)) : 0,
        reusable = job.resumed_from || (finished && (job.source_job || job.status === "done"));
      if (!step && reusable && i + 1 < first) {
        li.dataset.state = "reused";
        node.textContent = "↺";
        state.textContent = "沿用先前數據";
      } else if (step?.status === "done" && li.dataset.state === "done")
        state.textContent = "完成 · " + human(step.seconds);
    });
  };
  // 4. Resume notice: say which analysis it continues, and that it uses Codex quota.
  const resume = $("#resume"),
    rq = $("#resume-question");
  new MutationObserver(() => {
    rq.textContent = shortQuestion(resume.title);
  }).observe(resume, { attributes: true, attributeFilter: ["title", "hidden"] });
  rq.textContent = shortQuestion(resume.title);
  resume.setAttribute("aria-label", "接續報告（會使用 Codex 用量）");
  // 6. Validation and errors are brought to the reader, next to what caused them.
  const q = $("#question"),
    err = $("#error"),
    ask = $("#ask");
  ask.addEventListener("submit", () => {
    if (q.value.trim().length < 3) {
      q.setAttribute("aria-invalid", "true");
      q.setAttribute("aria-describedby", "question-help error");
      ask.classList.remove("shake");
      void ask.offsetWidth;
      ask.classList.add("shake");
      q.focus({ preventScroll: true });
      requestAnimationFrame(() =>
        ask.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }),
      );
    }
  });
  q.addEventListener("input", () => {
    if (q.getAttribute("aria-invalid") && q.value.trim().length >= 3) {
      q.removeAttribute("aria-invalid");
      q.setAttribute("aria-describedby", "question-help");
      err.hidden = true;
    }
  });
  new MutationObserver(() => {
    if (!err.hidden) {
      const r = err.getBoundingClientRect();
      if (r.top < 70 || r.bottom > innerHeight)
        err.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
  }).observe(err, { attributes: true, attributeFilter: ["hidden"] });
  // 10. Empty table cells say so instead of looking broken.
  function fillEmpty() {
    for (const td of document.querySelectorAll("#answer td")) {
      if (!td.textContent.trim() && !td.children.length) {
        td.textContent = "—";
        td.classList.add("empty-cell");
        td.title = "此欄沒有提供內容";
      }
    }
  }
  let p3 = 0;
  new MutationObserver(() => {
    if (!p3)
      p3 = requestAnimationFrame(() => {
        p3 = 0;
        fillEmpty();
        syncShortcuts();
        const n = $(".summary-number");
        if (n) {
          const t = n.textContent.trim(),
            isNum = /^[-+]?\d[\d,.]*\s*[^\s\d]{0,8}$/.test(t);
          n.classList.toggle("is-text", !isNum);
          n.classList.toggle("is-long", !isNum && t.length > 14);
        }
        const pv = $(".probability-value");
        if (pv) {
          const t = [...pv.childNodes]
            .filter((x) => x.nodeType === 3)
            .map((x) => x.textContent)
            .join("")
            .trim();
          pv.classList.toggle("is-long", t.length > 14 && !/^[-+]?\d[\d,.]*\s*[^\s\d]{0,8}$/.test(t));
        }
      });
  }).observe($("#answer"), { childList: true });
  fillEmpty();
  syncShortcuts();
})();
