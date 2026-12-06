// Shared state, API client, DOM helpers, status/history panels, citation text and tables.
const $ = (s) => document.querySelector(s),
  token = $('meta[name="oracle-token"]').content;
let current = null,
  timer = null,
  start = 0,
  last = null,
  previewKey = "",
  outlineObserver = null,
  pollFailures = 0;
const labels = { ok: "已取到資料", lead: "只有線索／無可用數據", error: "取數失敗", unchecked: "未檢查" };
async function api(path, body) {
  const r = await fetch(path, {
    signal: AbortSignal.timeout(20000),
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Oracle-Token": token },
    body: body ? JSON.stringify(body) : undefined,
  });
  let d;
  try {
    d = await r.json();
  } catch {
    const e = new Error(
      r.ok
        ? "伺服器回應格式不正確，請重新整理頁面。"
        : "伺服器暫時未能處理（HTTP " + r.status + "），請重新整理；如持續出現請重新啟動數字先知。",
    );
    e.status = r.status;
    throw e;
  }
  if (!r.ok || (d.error && !d.id)) {
    const e = new Error(d.error || "請求失敗");
    e.status = r.status;
    throw e;
  }
  return d;
}
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function badge(s) {
  return el("span", labels[s] || s, "badge " + s);
}
function time(s) {
  return s ? new Date(s).toLocaleString("zh-HK", { timeZone: "Asia/Hong_Kong", hour12: false }) : "尚未檢查";
}
function error(e) {
  $("#error").textContent = e.message || String(e);
  $("#error").hidden = false;
}
async function status() {
  try {
    const d = await api("/api/status");
    const host = $("#sources");
    host.replaceChildren();
    for (const s of d.sources) {
      if (s.id === "coingecko") continue;
      const row = el("div", undefined, "source"),
        info = el("div");
      info.append(el("span", s.name, "source-name"), el("small", s.error || s.description));
      row.append(info, badge(s.status));
      row.title = "最近請求：" + time(s.checked_at);
      host.append(row);
    }
    return d;
  } catch (e) {
    $("#sources").textContent = "伺服器未連接，請確認本地服務仍在運行。";
  }
}
async function history() {
  try {
    const reports = await api("/api/history");
    $("#history").replaceChildren();
    for (const r of reports) {
      const b = el("button", undefined, "history-entry");
      b.append(
        el("span", (r.revision_of ? "修正版 · " : "") + time(r.created_at), "history-date"),
        el("span", r.question, "history-question"),
      );
      b.disabled = !!timer;
      b.onclick = async () => {
        try {
          const d = await api("/api/reports/" + r.id);
          render(d);
          $("#history-panel").open = false;
        } catch (e) {
          error(e);
        }
      };
      $("#history").append(b);
    }
    if (!reports.length) $("#history").textContent = "完成第一份分析後會出現在這裏。";
  } catch (e) {
    $("#history").textContent = "研究紀錄暫時未能讀取。";
  }
}
function busy(on) {
  document.querySelectorAll(".history-entry").forEach((b) => (b.disabled = on));
  $("#submit").disabled = on;
  $("#resume").disabled = on;
  $("#check").disabled = on;
  $("#progress").hidden = !on;
  $("#empty").hidden = on || !!last;
  $("#save-key").disabled = on;
  $("#download").disabled = on;
}
function cited(tag, text) {
  const n = el(tag);
  for (const part of expandCitationRanges(String(text ?? "")).split(/(\[[a-z][a-z0-9_]*\])/g)) {
    const id = part.slice(1, -1);
    if (part.startsWith("[") && (last?.sources || []).some((s) => s.id === id)) {
      const source = (last.sources || []).find((s) => s.id === id),
        a = el("a", source.name, "citation");
      a.href = "#evidence-" + id;
      a.title = "查閱證據：" + source.name + " [" + id + "]";
      a.setAttribute("aria-label", "查閱證據：" + source.name);
      a.onclick = () => {
        const target = document.getElementById("evidence-" + id);
        if (target) {
          target.open = true;
          for (let parent = target.parentElement; parent; parent = parent.parentElement)
            if (parent.tagName === "DETAILS") parent.open = true;
        }
      };
      if (n.lastChild?.nodeType === 1 && n.lastChild.classList?.contains("citation"))
        n.append(document.createTextNode("、"));
      n.append(a);
    } else if (part) n.append(document.createTextNode(part));
  }
  return n;
}
function paragraphs(host, values) {
  for (const v of values || []) host.append(cited("p", v));
}
function table(headers, rows) {
  const wrap = el("div", undefined, "table-wrap"),
    t = el("table"),
    head = el("thead"),
    tr = el("tr");
  for (const h of headers) {
    const cell = el("th", h);
    cell.scope = "col";
    tr.append(cell);
  }
  head.append(tr);
  t.append(head);
  const body = el("tbody");
  for (const row of rows) {
    const r = el("tr");
    for (const [i, v] of row.entries()) {
      const cell = cited("td", String(v ?? "未提供"));
      cell.dataset.label = headers[i] || "";
      if (typeof v === "number" || /^[-+−]?\d[\d,.]*(%|倍|期)?$/.test(String(v)))
        cell.classList.add("numeric");
      r.append(cell);
    }
    body.append(r);
  }
  t.append(body);
  wrap.append(t);
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", headers.join("、") + "；可橫向捲動");
  return wrap;
}
