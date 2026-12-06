// Question-writing hint: a yes/no question about a far price threshold only ever returns a small tail
// number. Suggest asking for direction and range too, so the answer shows the whole distribution.
(() => {
  const box = $("#question"),
    form = $("#ask");
  if (!box || !form) return;
  const hint = el("div", undefined, "question-hint");
  hint.hidden = true;
  hint.setAttribute("role", "note");
  const text = el(
    "p",
    "提示：「會唔會跌到／升到某個數」通常只得到一個好細嘅尾部機率。順便問埋升跌方向同最可能範圍，會見到完整嘅機率分佈。",
  );
  const add = el("button", "加入建議問法", "quiet");
  add.type = "button";
  hint.append(text, add);
  form.after(hint);
  const SUFFIX = "請同時俾出升跌方向機率、最可能範圍，同各升跌幅度（期末及期間曾觸及）的機率。";
  const threshold = /(會唔會|會否|會不會|有幾大|機率|機會|可能).{0,24}(跌|升|穿|到|觸及|破)|(跌|升).{0,6}(至少|超過|\d+\s*%)/;
  const covered = /(方向|範圍|區間|分佈|升跌機率|中位)/;
  function check() {
    const q = box.value.trim();
    hint.hidden = !(q.length >= 6 && threshold.test(q) && !covered.test(q));
  }
  box.addEventListener("input", check);
  add.addEventListener("click", () => {
    box.value = box.value.trim().replace(/[？?。]?$/, "？") + SUFFIX;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.focus();
    check();
  });
})();
