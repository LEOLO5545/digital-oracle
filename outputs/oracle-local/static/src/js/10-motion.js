// Motion and interaction effects (presentation only).
// Motion & interaction layer (presentation only; never changes report data).
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches,
    fine = matchMedia("(pointer:fine)").matches;
  if (!reduce) document.documentElement.classList.add("js-motion");
  // Header state and reading progress, throttled to one update per frame.
  const header = $("header"),
    bar = $(".scroll-progress");
  let ticking = false;
  function onScroll() {
    ticking = false;
    const y = scrollY,
      max = document.documentElement.scrollHeight - innerHeight;
    header.classList.toggle("scrolled", y > 12);
    bar.style.setProperty("--progress", max > 0 ? Math.min(1, y / max).toFixed(4) : 0);
  }
  addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(onScroll);
      }
    },
    { passive: true },
  );
  onScroll();
  // Scroll reveal.
  const revealer = reduce
    ? null
    : new IntersectionObserver(
        (items) => {
          for (const e of items)
            if (e.isIntersecting) {
              e.target.classList.add("in");
              revealer.unobserve(e.target);
            }
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.06 },
      );
  function reveal(nodes, step = 0.06) {
    if (!revealer) return;
    let i = 0;
    for (const n of nodes) {
      if (!n || n.classList.contains("reveal")) continue;
      n.classList.add("reveal");
      n.style.setProperty("--delay", Math.min(i++ * step, 0.36) + "s");
      revealer.observe(n);
    }
  }

  reveal(document.querySelectorAll(".empty li"), 0.1);
  reveal([$(".footer-tools"), $(".footer-mark")]);
  // Pointer spotlight on surfaces.
  if (fine)
    document.addEventListener(
      "pointermove",
      (e) => {
        const t = e.target.closest?.("#ask,.quick-summary,.history-entry");
        if (!t) return;
        const r = t.getBoundingClientRect();
        t.style.setProperty("--mx", e.clientX - r.left + "px");
        t.style.setProperty("--my", e.clientY - r.top + "px");
      },
      { passive: true },
    );
  // Magnetic primary button.
  const primary = $("#submit");
  if (fine && !reduce) {
    primary.addEventListener("pointermove", (e) => {
      const r = primary.getBoundingClientRect();
      primary.style.setProperty("--tx", ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) + "px");
      primary.style.setProperty("--ty", ((e.clientY - r.top - r.height / 2) * 0.28).toFixed(1) + "px");
    });
    primary.addEventListener("pointerleave", () => {
      primary.style.setProperty("--tx", "0px");
      primary.style.setProperty("--ty", "0px");
    });
  }
  // Rotating example questions in the empty console.
  const q = $("#question"),
    examples = [
      q.placeholder,
      "例如：黃金未來一個月的持倉與期權訊號有沒有矛盾？",
      "例如：Bitcoin 三個月內跌穿某個價位的機率有多大？",
      "例如：香港明年平均失業率會升還是跌？",
      "例如：美國國債收益率曲線正在反映甚麼？",
    ];
  let ex = 0;
  if (!reduce)
    setInterval(() => {
      if (q.value || document.activeElement === q || document.hidden) return;
      q.classList.add("placeholder-out");
      setTimeout(() => {
        ex = (ex + 1) % examples.length;
        q.placeholder = examples[ex];
        q.classList.remove("placeholder-out");
      }, 380);
    }, 4200);
  // Count-up for numeric results.
  function countUp(node, dur = 1400) {
    const text = node.textContent.trim(),
      m = text.match(/^([^\d-]*)(-?\d+(?:\.\d+)?)(.*)$/s);
    if (!m || node.dataset.counted === text) return;
    node.dataset.counted = text;
    if (reduce || document.hidden) return;
    const [, pre, num, post] = m,
      target = parseFloat(num),
      dec = (num.split(".")[1] || "").length,
      start = performance.now(),
      first = node.firstChild && node.firstChild.nodeType === 1 ? node.firstChild : null;
    const textNode = [...node.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.textContent));
    if (!textNode) return;
    const original = textNode.textContent;
    const tpre = original.slice(0, original.indexOf(num)),
      tpost = original.slice(original.indexOf(num) + num.length);
    (function tick(now) {
      const k = Math.min(1, (now - start) / dur),
        e = 1 - Math.pow(1 - k, 4);
      textNode.textContent = tpre + (target * e).toFixed(dec) + tpost;
      if (k < 1) requestAnimationFrame(tick);
      else textNode.textContent = original;
    })(start);
    setTimeout(() => {
      textNode.textContent = original;
    }, dur + 250);
  }
  // Range bar under the headline figure: shows the reported range and centre.
  function rangeBar() {
    const box = $("#quick-summary"),
      r = last?.report;
    if (!box || !r) return;
    box.querySelector(".range-bar")?.remove();
    const p = r.answer || r.probability || {},
      range = p.range,
      est = typeof p.estimate === "number" ? p.estimate : null;
    if (
      !Array.isArray(range) ||
      range.length < 2 ||
      !range.every((v) => typeof v === "number" && isFinite(v)) ||
      range[1] <= range[0]
    )
      return;
    const unit = r.answer ? (p.unit ?? "") : "%",
      [lo, hi] = range,
      span = hi - lo,
      hb = Array.isArray(p.historical_band?.range) ? p.historical_band.range : null;
    let min = Math.min(lo - span * 0.75, hb ? hb[0] - span * 0.25 : Infinity),
      max = Math.max(hi + span * 0.75, hb ? hb[1] + span * 0.25 : -Infinity);
    if (unit === "%" && !r.answer) {
      min = Math.max(0, min);
      max = Math.min(100, max);
    }
    const pos = (v) => (((v - min) / (max - min)) * 100).toFixed(2) + "%",
      fmt = (v) => Math.round(v * 100) / 100 + unit;
    const wrap = el("div", undefined, "range-bar");
    wrap.setAttribute("role", "img");
    wrap.setAttribute(
      "aria-label",
      "合理範圍 " + fmt(lo) + " 至 " + fmt(hi) + (est != null ? "，中心 " + fmt(est) : ""),
    );
    const track = el("span", undefined, "track"),
      band = el("span", undefined, "band");
    if (hb) {
      const h = el("span", undefined, "hist");
      h.style.left = pos(hb[0]);
      h.style.width = (((hb[1] - hb[0]) / (max - min)) * 100).toFixed(2) + "%";
      h.title = "歷史波動參照（一個標準差）：" + fmt(hb[0]) + "–" + fmt(hb[1]);
      wrap.append(h);
      const l = el("span", "歷史波動 " + fmt(hb[0]) + "–" + fmt(hb[1]), "hist-label");
      wrap.append(l);
      wrap.classList.add("has-hist");
    }
    band.style.left = pos(lo);
    band.style.width = (((hi - lo) / (max - min)) * 100).toFixed(2) + "%";
    wrap.append(track, band);
    const tl = el("span", fmt(lo), "tick"),
      th = el("span", fmt(hi), "tick");
    tl.style.left = pos(lo);
    th.style.left = pos(hi);
    wrap.append(tl, th);
    if (est != null && est >= min && est <= max) {
      const mark = el("span", undefined, "mark");
      mark.style.left = pos(est);
      wrap.append(mark);
    }
    box.querySelector(".summary-top")?.after(wrap);
  }
  // Run an effect once, when the element first becomes visible.
  const seenIO = new IntersectionObserver(
    (items) => {
      for (const e of items)
        if (e.isIntersecting) {
          seenIO.unobserve(e.target);
          const f = e.target._onSeen;
          e.target._onSeen = null;
          f && f();
        }
    },
    { threshold: 0.35 },
  );
  function whenSeen(n, f) {
    if (!n) return;
    n._onSeen = f;
    seenIO.unobserve(n);
    seenIO.observe(n);
  }
  window.oracleWhenSeen = whenSeen;
  // Enhance every freshly rendered report.
  let pending = 0;
  function enhance() {
    pending = 0;
    const answer = $("#answer");
    if (!answer.children.length) return;
    let n = 0;
    for (const h of answer.querySelectorAll(":scope>h2"))
      h.dataset.index = String(++n).padStart(2, "0") + " —";
    rangeBar();
    const num = $(".summary-number");
    if (num) whenSeen(num, () => countUp(num));
    for (const s of document.querySelectorAll("#research-metrics strong"))
      whenSeen(s, () => countUp(s, 1100));
    const rb = $(".range-bar");
    if (rb) whenSeen(rb, () => rb.classList.add("in"));
    reveal([$("#quick-summary")]);
    reveal(
      answer.querySelectorAll(
        ":scope>h2,:scope>.layer,:scope>.table-wrap,:scope>.advanced,:scope>.probability-card,:scope>.conclusion,:scope>h3",
      ),
      0.05,
    );
  }
  new MutationObserver(() => {
    if (!pending) pending = requestAnimationFrame(enhance);
  }).observe($("#answer"), { childList: true });
  // Opening a disclosure gently brings its contents in.
  document.addEventListener(
    "toggle",
    (e) => {
      const d = e.target;
      if (reduce || d.tagName !== "DETAILS" || !d.open) return;
      d.classList.add("animating");
      clearTimeout(d._anim);
      d._anim = setTimeout(() => d.classList.remove("animating"), 700);
    },
    true,
  );
  // Keep the hero source count honest: it mirrors the observatory list.
  new MutationObserver(() => {
    const c = document.querySelectorAll("#sources .source").length,
      n = $("#source-count");
    if (c && n) n.textContent = c;
  }).observe($("#sources"), { childList: true });
})();
