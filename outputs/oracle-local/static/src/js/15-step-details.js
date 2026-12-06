// Per-step detail cards inside the timeline.
// Rich analysis steps: each step says what it is doing and shows what it has collected so far.
(() => {
  const doing = [
    "理解問題、界定事件與期限，規劃要取得的市場訊號",
    "並行抓取價格、利率、持倉、期權及事件合約",
    "計算回報、波動、相關性，並檢查異常訊號",
    "逐層分析核心訊號：市場反映甚麼、有何限制",
    "生成一眼結論草稿",
    "補充宏觀背景，核對引用與數字，必要時修正",
    "整理最終報告",
  ];
  const kv = (k, v) => {
    const d = el("div", undefined, "kv");
    d.append(el("dt", k), el("dd", v));
    return d;
  };
  function card() {
    return el("dl", undefined, "step-card");
  }
  function content(i, job, state) {
    const p = job.plan || {},
      srcs = job.sources || [],
      q = job.quantitative,
      rep = job.report || job.generated_report;
    if (state === "waiting") return null;
    if (i === 1) {
      if (!p.core_variable && !p.horizon) return null;
      const c = card();
      if (p.core_variable) c.append(kv("核心變量", p.core_variable));
      if (p.horizon) c.append(kv("時間窗口", p.horizon));
      const cats = [...new Set((p.signals || []).map((s) => s.layer).filter(Boolean))];
      if (cats.length) c.append(kv("分析層面", cats.join("、")));
      if (p.signals?.length) c.append(kv("規劃訊號", p.signals.length + " 個"));
      return c;
    }
    if (i === 2) {
      const sigs = p.signals || [];
      if (!sigs.length) return null;
      const map = new Map(srcs.map((s) => [s.id, s]));
      const wrap = el("div", undefined, "step-chips");
      for (const s of sigs) {
        const st = map.get(s.id)?.status || "pending",
          chip = el("span", undefined, "step-chip");
        chip.dataset.state = st;
        chip.dataset.id = s.id;
        chip.title = (s.reason || s.label) + (map.get(s.id)?.error ? "\n" + map.get(s.id).error : "");
        chip.append(el("i", st === "ok" ? "✓" : st === "error" ? "!" : ""), el("span", s.label));
        wrap.append(chip);
      }
      return wrap;
    }
    if (i === 3) {
      if (!q && !job.promotions) return null;
      const c = card();
      if (q) {
        c.append(kv("價格序列", (q.price_series_count ?? "—") + " 條完整序列"));
        c.append(kv("共同日期比較", (q.pair_count ?? "—") + " 組"));
        const top = q.strongest_pairs?.[0];
        if (top)
          c.append(kv("最強相關", top.a + " × " + top.b + "：" + Number(top.return_correlation).toFixed(2)));
      }
      if (job.promotions?.length) c.append(kv("升級異常訊號", job.promotions.map((x) => x.name).join("、")));
      return c;
    }
    if (i === 4) {
      const layers = rep?.layers;
      if (!layers?.length) return null;
      const c = card();
      c.append(
        kv(
          "分析層次",
          layers
            .map(
              (l, k) =>
                String(k + 1).padStart(2, "0") +
                " " +
                l.title.replace(/^[一二三四五六七八九十]+[、．.：:]\s*/, ""),
            )
            .join("\n"),
        ),
      );
      return c;
    }
    if (i === 5) {
      if (!rep) return null;
      const c = card();
      const a = rep.answer || rep.probability || {};
      c.append(
        kv("草稿結論", rep.headline_summary || String(rep.conclusion || "").split(/(?<=[。！？])/)[0]),
      );
      try {
        c.append(
          kv(
            "初步答案",
            answerValue(rep) + (a.range ? "（範圍 " + a.range.join("–") + answerUnit(rep) + "）" : ""),
          ),
        );
      } catch (e) {}
      return c;
    }
    if (i === 6) {
      const f = job.quality_audit?.qualitative_audit?.findings,
        rv = job.revisions?.length;
      if (f == null && !rv) return null;
      const c = card();
      c.append(
        kv(
          "核對結果",
          job.quality_audit?.passed === false ? "有 " + (f?.length || 0) + " 項核對意見" : "核對通過",
        ),
      );
      if (rv) c.append(kv("修訂", "已按核對意見修正 " + rv + " 次"));
      return c;
    }
    if (i === 7) {
      if (job.status !== "done" || !job.report) return null;
      const c = card(),
        review = reviewState(job);
      c.append(kv(review.final ? "最終答案" : "答案（" + review.label + "）", answerValue(job.report)));
      return c;
    }
    return null;
  }
  function sig(node) {
    return node
      ? node.textContent +
          "|" +
          [...node.querySelectorAll("[data-state]")].map((x) => x.dataset.state).join("")
      : "";
  }
  const prev = renderTimeline;
  renderTimeline = function (job) {
    prev(job);
    const root = $("#timeline");
    if (!root || !job.pipeline) return;
    root.querySelectorAll("ol>li").forEach((li, k) => {
      const i = k + 1,
        state = li.dataset.state;
      let rich = li.querySelector(".step-rich");
      if (!rich) {
        rich = el("div", undefined, "step-rich");
        rich.append(el("p", "", "step-doing"), el("div", undefined, "step-body"));
        li.append(rich);
      }
      rich.querySelector(".step-doing").textContent =
        state === "running" ? doing[i - 1] + "…" : state === "waiting" ? "" : doing[i - 1];
      const body = rich.querySelector(".step-body"),
        next = content(i, job, state);
      if (i === 2 && next && body.firstChild?.classList?.contains("step-chips")) {
        for (const c of next.children) {
          const old = body.firstChild.querySelector(`[data-id="${CSS.escape(c.dataset.id)}"]`);
          if (old && old.dataset.state !== c.dataset.state) {
            old.replaceWith(c);
            c.classList.add("flip");
          } else if (!old) body.firstChild.append(c);
        }
        return;
      }
      if (sig(next) !== sig(body.firstChild)) body.replaceChildren(...(next ? [next] : []));
    });
  };
})();
