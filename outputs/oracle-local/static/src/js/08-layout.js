// Moves existing panels into the footer tools and the outline menu.
// Presentation only: relocate existing controls without replacing their handlers.
const footerTools = el("section", undefined, "footer-tools");
$(".workspace").append(footerTools);
footerTools.append($("#history-panel"), $(".plan-details"));
const evidencePanel = el("details");
evidencePanel.append(el("summary", "查閱證據"), $(".evidence-title"), $("#evidence"));
footerTools.append(evidencePanel);
const observatoryPanel = el("details");
observatoryPanel.append(el("summary", "資源觀測站"), $("#observatory"));
footerTools.append(observatoryPanel);
$('.header-nav a[href="#observatory"]').addEventListener("click", () => {
  observatoryPanel.open = true;
});
const outlineMenu = el("details", undefined, "outline-menu");
outlineMenu.append(el("summary", "研究導覽"));
$("#report-outline").before(outlineMenu);
outlineMenu.append($("#report-outline"));
const wideNavigation = matchMedia("(min-width:1024px)");
outlineMenu.open = wideNavigation.matches;
wideNavigation.addEventListener("change", (e) => {
  outlineMenu.open = e.matches;
});
