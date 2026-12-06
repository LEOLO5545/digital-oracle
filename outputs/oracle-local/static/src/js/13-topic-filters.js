// Example-question topic filters.
// Topic filters: show a focused set of example questions; "熱門" by default.
(() => {
  const filters = [...document.querySelectorAll(".topic-filters [data-filter]")],
    chips = [...document.querySelectorAll(".suggestions [data-q]")];
  if (!filters.length) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function apply(key, animate) {
    let i = 0;
    for (const c of chips) {
      const show = key === "all" || (key === "hot" ? c.hasAttribute("data-hot") : c.dataset.cat === key);
      const was = !c.hidden;
      c.hidden = !show;
      if (show && animate && !reduce) {
        c.classList.remove("enter");
        c.style.animationDelay = i * 35 + "ms";
        void c.offsetWidth;
        c.classList.add("enter");
      }
      if (show) {
        i++;
        const n = c.querySelector("span");
        if (n) n.textContent = String(i).padStart(2, "0");
      }
    }
    for (const f of filters) f.setAttribute("aria-pressed", String(f.dataset.filter === key));
  }
  for (const f of filters) f.addEventListener("click", () => apply(f.dataset.filter, true));
  apply("hot", false);
})();
