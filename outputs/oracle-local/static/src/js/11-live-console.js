// Live analysis console, waiting notices, data bars, citation cards.
// Round 2: live analysis console, reactive hero, data bars, citation cards, disclosure motion.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches,
    fine = matchMedia("(pointer:fine)").matches;
  const energy = (d) => document.dispatchEvent(new CustomEvent("oracle:energy", { detail: d }));
  const baseTitle = document.title;
  // ---- Reactive hero: the field listens while you type or browse examples.
  const q = $("#question");
  let lastLen = 0;
  q.addEventListener("input", () => {
    energy({ pulse: Math.min(1, 0.35 + Math.abs(q.value.length - lastLen) * 0.08) });
    lastLen = q.value.length;
  });
  q.addEventListener("focus", () => energy({ pulse: 0.4 }));
  for (const b of document.querySelectorAll("[data-q]"))
    b.addEventListener("pointerenter", () => energy({ pulse: 0.5 }));
  $("#ask").addEventListener("submit", () => {
    if (q.value.trim().length >= 3) energy({ pulse: 1 });
  });
  // Keyboard: "/" focuses the question, ⌘/Ctrl+Enter submits.
  addEventListener("keydown", (e) => {
    if (
      e.key === "/" &&
      !e.metaKey &&
      !e.ctrlKey &&
      !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") &&
      !document.activeElement?.isContentEditable
    ) {
      e.preventDefault();
      q.focus({ preventScroll: true });
      q.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
  });
  q.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !$("#submit").disabled) {
      e.preventDefault();
      $("#ask").requestSubmit();
    }
  });
  // ---- Text decode for mono eyebrows (Latin only; Chinese stays still).
  const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/—·";
  function decode(node, dur = 900) {
    if (reduce || !node || node.dataset.decoded) return;
    node.dataset.decoded = "1";
    const targets = [...node.childNodes].filter((n) => n.nodeType === 3 && /[A-Z]/.test(n.textContent));
    for (const t of targets) {
      const final = t.textContent,
        start = performance.now();
      (function tick(now) {
        const k = Math.min(1, (now - start) / dur);
        let out = "";
        for (let i = 0; i < final.length; i++) {
          const c = final[i];
          out += c === " " || i < final.length * k ? c : glyphs[(Math.random() * glyphs.length) | 0];
        }
        t.textContent = out;
        if (k < 1) requestAnimationFrame(tick);
        else t.textContent = final;
      })(start);
    }
  }
  setTimeout(() => decode($(".intro .eyebrow")), 150);
  // ---- Live analysis console, driven by the same job object as the timeline.
  const titles = [
    "理解問題與規劃訊號",
    "拉取市場數據",
    "計算統計與異常檢查",
    "分析核心訊號",
    "生成一眼結論（草稿）",
    "宏觀背景與核對",
    "完成",
  ];
  let lastJob = null,
    watched = false,
    board = null,
    boardJob = null,
    clock = 0,
    startedAt = 0,
    scrolledFor = null;
  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60),
      s = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }
  function requestStop(btn, label) {
    if (!current || btn.disabled) return;
    if (!btn.classList.contains("armed")) {
      btn.classList.add("armed");
      btn.textContent = "確定停止？";
      clearTimeout(btn._arm);
      btn._arm = setTimeout(() => {
        btn.classList.remove("armed");
        btn.textContent = label;
      }, 4000);
      return;
    }
    clearTimeout(btn._arm);
    board?.querySelectorAll(".live-stop,.alert-stop").forEach((b) => {
      b.disabled = true;
      b.classList.remove("armed");
      b.textContent = "停止中…";
    });
    api("/api/cancel", { id: current }).catch((e) => {
      board?.querySelectorAll(".live-stop,.alert-stop").forEach((b) => {
        b.disabled = false;
        b.classList.remove("armed");
        b.textContent = "停止分析";
      });
      // Show the reason right beside the button, not at the top of the page.
      const msg = /not found|unexpected token|not valid json/i.test(e.message)
        ? "停止失敗：server 仍是舊版本，未有停止功能。請關閉 server 的 Terminal 視窗（或按 Ctrl+C）再重新開啟。"
        : "停止失敗：" + e.message;
      let note = board?.querySelector(".stop-note");
      if (board && !note) {
        note = el("p", "", "stop-note");
        board.querySelector(".live-timer").append(note);
      }
      if (note) note.textContent = msg;
    });
  }
  // Waiting notice: shown when a Codex call passes half its limit (at least 60 s).
  let dismissed = "";
  function waitingNotice(job) {
    let box = board.querySelector(".live-alert");
    if (!box) {
      box = el("div", undefined, "live-alert");
      box.setAttribute("role", "status");
      box.hidden = true;
      const text = el("p", "", "alert-text"),
        acts = el("div", undefined, "alert-actions"),
        wait = el("button", "繼續等", "alert-wait"),
        stopB = el("button", "停止分析", "alert-stop");
      wait.type = stopB.type = "button";
      wait.onclick = () => {
        dismissed = box.dataset.key;
        box.hidden = true;
      };
      stopB.onclick = () => requestStop(stopB, "停止分析");
      acts.append(wait, stopB);
      box.append(el("strong", "Codex 回覆比平時慢"), text, acts);
      board.querySelector(".live-now").after(box);
    }
    const calls = Object.values(job.models_active || {})
      .map((c) => ({ ...c, waited: (Date.now() - Date.parse(c.started_at)) / 1000 }))
      .filter((c) => isFinite(c.waited) && c.timeout_seconds);
    const worst = calls.sort((a, b) => b.waited / b.timeout_seconds - a.waited / a.timeout_seconds)[0];
    let retry = board.querySelector(".live-retry");
    if (job.planning_retry) {
      if (!retry) {
        retry = el("p", "", "live-retry");
        board.querySelector(".live-now").after(retry);
      }
      retry.textContent = (job.pipeline || []).some((p) => p.index === 2)
        ? "第一次規劃未成功，已自動重試並成功。"
        : "第一次規劃未成功（Codex 冇及時回覆），正在自動重試第 2 次…";
    } else retry?.remove();
    if (
      !worst ||
      worst.waited < Math.max(60, worst.timeout_seconds * 0.5) ||
      dismissed === worst.started_at
    ) {
      box.hidden = true;
      return;
    }
    box.dataset.key = worst.started_at;
    box.hidden = false;
    const planning = /規劃/.test(worst.phase),
      limit = Math.round(worst.timeout_seconds / 60);
    box.querySelector(".alert-text").textContent =
      `「${worst.phase}」已等咗 ${fmt(worst.waited)}，仍未收到 Codex 回覆（呢步上限約 ${limit} 分鐘，逾時會${planning && !job.planning_retry ? "自動重試一次" : "停止並保存已取得的數據"}）。可能係用量接近上限或者伺服器繁忙。你可以繼續等，或者先停止，稍後再試。`;
  }
  function buildBoard() {
    board = el("section", undefined, "live-board");
    board.setAttribute("aria-label", "分析進行中");
    const head = el("div", undefined, "live-head"),
      left = el("div");
    const tag = el("p", undefined, "eyebrow live-tag");
    tag.append(el("span", undefined, "live-dot"), document.createTextNode("LIVE ANALYSIS"));
    left.append(tag, el("p", "", "live-question"));
    const timer = el("div", undefined, "live-timer");
    timer.append(el("strong", "00:00"), el("span", "已用時間"));
    // Stop: first press arms, second press stops (no browser dialogs).
    const stop = el("button", "停止分析", "live-stop");
    stop.type = "button";
    stop.setAttribute("aria-live", "polite");
    stop.onclick = () => requestStop(stop, "停止分析");
    timer.append(stop);
    head.append(left, timer);
    const steps = el("div", undefined, "live-steps");
    for (let i = 0; i < 7; i++) {
      const seg = el("span");
      seg.dataset.state = "waiting";
      steps.append(seg);
    }
    const now = el("div", undefined, "live-now");
    now.append(
      el("span", "", "live-step-no"),
      el("strong", "", "live-step-name"),
      el("span", "", "live-count"),
    );
    const grid = el("div", undefined, "live-grid");
    const note = el(
      "p",
      "複雜分析一般需時 10–20 分鐘。你可以離開或重新整理此頁，返來會自動接續顯示進度。",
      "live-note",
    );
    board.append(head, steps, now, grid, note);
    (document.querySelector("#timeline") || $(".analysis-layout")).before(board);
  }
  function updateBoard(job) {
    const running = job.status === "running";
    if (!running) {
      if (board) {
        board.classList.add("leaving");
        const b = board;
        setTimeout(() => b.remove(), reduce ? 0 : 600);
        board = null;
      }
      clearInterval(clock);
      clock = 0;
      energy({ base: 0 });
      if (!watched) return;
      watched = false;
      document.title =
        job.status === "done"
          ? "✓ 分析完成 · " + baseTitle
          : job.status === "error"
            ? "! 分析中斷 · " + baseTitle
            : baseTitle;
      if (job.status === "done")
        setTimeout(() => {
          if (document.title.startsWith("✓")) document.title = baseTitle;
        }, 8000);
      return;
    }
    if (!board) buildBoard();
    watched = true;
    energy({ base: 0.45 });
    if (boardJob !== job.id) {
      boardJob = job.id;
      board.querySelector(".live-grid").replaceChildren();
    }
    startedAt = Date.parse(job.resume_started_at || job.created_at) || Date.now();
    board.querySelector(".live-question").textContent = job.question || "";
    const pipe = job.pipeline || [],
      cur = pipe.filter((x) => x.status === "running").at(-1) || pipe.at(-1),
      idx = cur?.index || 1;
    board.querySelectorAll(".live-steps span").forEach((seg, i) => {
      const st = pipe.find((x) => x.index === i + 1)?.status || "waiting";
      seg.dataset.state = st;
      seg.title = titles[i];
    });
    board.querySelector(".live-step-no").textContent = String(idx).padStart(2, "0") + " / 07";
    const name = board.querySelector(".live-step-name"),
      label = titles[idx - 1] || job.stage || "";
    if (name.textContent !== label) {
      name.textContent = label;
      if (!reduce) {
        name.classList.remove("swap");
        void name.offsetWidth;
        name.classList.add("swap");
      }
    }
    // Signal board: one cell per planned signal, lit by its real fetch status.
    const grid = board.querySelector(".live-grid"),
      states = new Map((job.sources || []).map((s) => [s.id, s])),
      signals = job.plan?.signals || [];
    for (const [i, sig] of signals.entries()) {
      let cell = grid.querySelector(`[data-id="${CSS.escape(sig.id)}"]`);
      if (!cell) {
        cell = el("div", undefined, "live-cell");
        cell.dataset.id = sig.id;
        cell.append(el("i"), el("span", sig.label), el("small", sig.layer || ""));
        if (!reduce) cell.style.animationDelay = Math.min(i * 30, 600) + "ms";
        grid.append(cell);
      }
      const st = states.get(sig.id),
        s = st?.status || "pending";
      if (cell.dataset.state !== s) {
        cell.dataset.state = s;
        cell.title = sig.label + (st?.error ? "：" + st.error : "");
      }
    }
    const ok = (job.sources || []).filter((s) => s.status === "ok").length,
      bad = (job.sources || []).filter((s) => s.status === "error").length;
    board.querySelector(".live-count").textContent = signals.length
      ? `${ok} / ${signals.length} 已取得` + (bad ? ` · ${bad} 失敗` : "")
      : "";
    document.title = "(" + idx + "/7) " + label + " · 數字先知";
    lastJob = job;
    waitingNotice(job);
    if (!clock) {
      const t = board.querySelector(".live-timer strong");
      const tick = () => {
        t.textContent = fmt((Date.now() - startedAt) / 1000);
        if (board && lastJob) waitingNotice(lastJob);
      };
      tick();
      clock = setInterval(tick, 1000);
    }
    if (scrolledFor !== job.id) {
      scrolledFor = job.id;
      const r = board.getBoundingClientRect();
      if (r.top > innerHeight * 0.6 || r.bottom < 0)
        board.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    }
  }
  // Whenever the app leaves the busy state (done, failed or stopped), close the console,
  // even if no data arrived and the timeline was never re-rendered.
  new MutationObserver(() => {
    if (board && !$("#submit").disabled) updateBoard({ status: "stopped" });
  }).observe($("#submit"), { attributes: true, attributeFilter: ["disabled"] });
  const originalTimeline = renderTimeline;
  renderTimeline = function (job) {
    originalTimeline(job);
    try {
      updateBoard(job);
    } catch (e) {
      console.warn(e);
    }
  };
  // ---- Data bars inside tables: correlations and probabilities become visible magnitudes.
  function bars() {
    for (const t of document.querySelectorAll("#answer table")) {
      const heads = [...t.querySelectorAll("thead th")].map((th) => th.textContent);
      heads.forEach((h, col) => {
        const corr = /相關/.test(h),
          prob = /概率|機率/.test(h);
        if (!corr && !prob) return;
        for (const tr of t.querySelectorAll("tbody tr")) {
          const td = tr.children[col];
          if (!td || td.dataset.bar) continue;
          const v = parseFloat(td.textContent.replace("−", "-"));
          if (!isFinite(v)) continue;
          const mag = corr ? Math.min(1, Math.abs(v)) : Math.min(1, Math.max(0, v / 100));
          if (corr && Math.abs(v) > 1) continue;
          td.dataset.bar = corr && v < 0 ? "neg" : "pos";
          td.style.setProperty("--v", mag.toFixed(3));
          td.classList.add("has-bar");
        }
      });
    }
  }
  // ---- Citation hover card with the source's provenance.
  const card = el("div", undefined, "cite-card");
  card.setAttribute("role", "tooltip");
  card.id = "cite-card";
  card.hidden = true;
  document.body.append(card);
  let hideT = 0;
  function showCard(a) {
    const id = a.hash.replace("#evidence-", ""),
      s = (last?.sources || []).find((x) => x.id === id);
    if (!s) return;
    clearTimeout(hideT);
    card.replaceChildren();
    const top = el("div", undefined, "cite-top");
    top.append(el("span", "[" + s.id + "]", "cite-id"), badge(s.status));
    card.append(top, el("strong", s.name));
    const meta = [];
    if (s.quality?.observation_date) meta.push("觀察日期 " + s.quality.observation_date);
    if (s.checked_at) meta.push("抓取 " + time(s.checked_at));
    if (s.error) meta.push(s.error);
    card.append(el("p", meta.join(" · ") || "未提供日期"), el("small", "點擊查閱完整證據 ↓"));
    card.hidden = false;
    a.setAttribute("aria-describedby", "cite-card");
    const r = a.getBoundingClientRect(),
      cw = Math.min(320, innerWidth - 24);
    card.style.width = cw + "px";
    let x = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), innerWidth - cw - 12),
      y = r.top - card.offsetHeight - 10;
    if (y < 70) y = r.bottom + 10;
    card.style.left = x + "px";
    card.style.top = y + "px";
    card.classList.remove("show");
    void card.offsetWidth;
    card.classList.add("show");
  }
  function hideCard() {
    hideT = setTimeout(() => {
      card.hidden = true;
      card.classList.remove("show");
    }, 120);
  }
  if (fine) {
    document.addEventListener("pointerover", (e) => {
      const a = e.target.closest?.("a.citation");
      if (a) showCard(a);
    });
    document.addEventListener("pointerout", (e) => {
      if (e.target.closest?.("a.citation")) hideCard();
    });
  }
  document.addEventListener("focusin", (e) => {
    if (e.target.matches?.("a.citation")) showCard(e.target);
  });
  document.addEventListener("focusout", (e) => {
    if (e.target.matches?.("a.citation")) hideCard();
  });
  addEventListener(
    "scroll",
    () => {
      if (!card.hidden) {
        card.hidden = true;
      }
    },
    { passive: true },
  );
  // ---- Smooth height for disclosures the reader opens by hand.
  const animated = ".layer,.advanced,.revision-history,.footer-tools>details,.question-details,.evidence";
  document.addEventListener("click", (e) => {
    const summary = e.target.closest?.("summary");
    if (!summary || reduce) return;
    const d = summary.parentElement;
    if (!d?.matches?.(animated) || d._busy) return;
    e.preventDefault();
    d._busy = true;
    const from = d.offsetHeight;
    if (d.open) {
      const to = summary.offsetHeight + parseFloat(getComputedStyle(d).borderTopWidth) * 2;
      d.style.overflow = "hidden";
      const a = d.animate(
        { height: [from + "px", to + "px"] },
        { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" },
      );
      a.onfinish = () => {
        d.open = false;
        d.style.overflow = "";
        d._busy = false;
      };
    } else {
      d.open = true;
      const to = d.offsetHeight;
      d.style.overflow = "hidden";
      const a = d.animate(
        { height: [from + "px", to + "px"] },
        { duration: Math.min(700, 380 + to / 12), easing: "cubic-bezier(.16,1,.3,1)" },
      );
      a.onfinish = () => {
        d.style.overflow = "";
        d._busy = false;
      };
    }
  });
  // ---- Report arrival: decode the eyebrow, draw data bars.
  let p2 = 0;
  new MutationObserver(() => {
    if (!p2)
      p2 = requestAnimationFrame(() => {
        p2 = 0;
        bars();
        const eb = $(".result-head .eyebrow");
        if (eb) {
          delete eb.dataset.decoded;
          window.oracleWhenSeen(eb, () => decode(eb, 700));
        }
        for (const t of document.querySelectorAll("#answer table:not(.bars-armed)")) {
          if (!t.querySelector("td.has-bar")) continue;
          t.classList.add("bars-armed");
          window.oracleWhenSeen(t, () => t.classList.add("bars-in"));
        }
      });
  }).observe($("#answer"), { childList: true });
})();
