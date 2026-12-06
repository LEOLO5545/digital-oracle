// Question box behaviour and the POWERED BY source list.
// Hero rebuild: search-style input, IME-safe Enter, auto-grow, POWERED BY from live source status.
(() => {
  const q = $("#question"),
    form = $("#ask");
  // Enter sends, Shift+Enter adds a line. Never send while an IME is composing (Cantonese/Chinese input).
  q.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    if (!$("#submit").disabled) form.requestSubmit();
  });
  // Grow with content (Safari has no field-sizing), up to a comfortable limit.
  const grow = () => {
    q.style.height = "auto";
    q.style.height = Math.min(q.scrollHeight, 200) + "px";
    form.classList.toggle("multiline", q.scrollHeight > 70);
  };
  q.addEventListener("input", grow);
  for (const b of document.querySelectorAll("[data-q]"))
    b.addEventListener("click", () => requestAnimationFrame(grow));
  addEventListener("resize", grow);
  grow();
  // POWERED BY: one pill per data source, mirroring the observatory's latest check.
  const palette = {
    Polymarket: "#2f6bff",
    Kalshi: "#f0783c",
    "US Treasury": "#2a4a9c",
    BIS: "#c23b4e",
    "CFTC COT": "#3b6ea5",
    "Yahoo Finance": "#7b2ff7",
    "Yahoo Options": "#8f4cf5",
    Deribit: "#4fbf7a",
    "Deribit Options": "#39a86a",
    CoinLore: "#e0a526",
    "SEC EDGAR": "#23456e",
    "World Bank": "#2fa4d9",
    Eastmoney: "#d8452f",
    "CNN Fear & Greed": "#f2b53c",
    "FRED 金融序列": "#3f7f8f",
    香港政府統計處: "#b8883d",
    香港差餉物業估價署: "#a07a3a",
    香港金管局: "#0f7c6b",
    港股通南向資金: "#c0392b",
    "Web Search": "#5b6770",
  };
  const short = {
    Polymarket: "PM",
    Kalshi: "K",
    "US Treasury": "T",
    BIS: "BIS",
    "CFTC COT": "COT",
    "Yahoo Finance": "Y",
    "Yahoo Options": "OPT",
    Deribit: "D",
    "Deribit Options": "DO",
    CoinLore: "CL",
    "SEC EDGAR": "SEC",
    "World Bank": "WB",
    Eastmoney: "EM",
    "CNN Fear & Greed": "FG",
    "FRED 金融序列": "FRED",
    香港政府統計處: "HK",
    香港差餉物業估價署: "RVD",
    香港金管局: "HKMA",
    港股通南向資金: "SB",
    "Web Search": "W",
  };
  const list = $("#powered-list");
  function build() {
    const rows = [...document.querySelectorAll("#sources .source")];
    if (!rows.length) return;
    list.replaceChildren();
    rows.forEach((r, i) => {
      const name = r.querySelector(".source-name")?.textContent || "",
        st = r.querySelector(".badge")?.className.replace("badge", "").trim() || "unchecked";
      const pill = el("span", undefined, "source-pill");
      pill.dataset.state = st;
      pill.style.setProperty("--c", palette[name] || "#56625d");
      pill.style.animationDelay = i * 40 + "ms";
      const label =
        { ok: "最近檢查正常", error: "最近一次取數失敗", lead: "只有線索", unchecked: "未檢查" }[st] || st;
      pill.title = name + " · " + label;
      pill.append(
        el("b", short[name] || name.slice(0, 2).toUpperCase()),
        el("span", name.replace(" 金融序列", "")),
      );
      list.append(pill);
    });
  }
  new MutationObserver(build).observe($("#sources"), { childList: true });
  build();
})();
