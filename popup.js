// Popup: shows your settings and saves changes to chrome.storage.
// content.js listens for those changes, so open LeetCode tabs update instantly.
const $ = (id) => document.getElementById(id);
const save = (obj) => chrome.storage.sync.set(obj);

chrome.storage.sync.get(FS_DEFAULTS, (s) => {
  $("enabled").checked = s.enabled;
  $("mascot").checked = s.mascot;
  $("celebrate").checked = s.celebrate;
  $("stats").checked = s.stats;
  $("stickers").checked = s.stickers;
  $("souls").checked = s.souls;
  $("gothic").checked = s.gothic;
  $("focus").value = s.focus;
  $("dim").value = s.dim;
  $("glass").value = s.glass;
  showPct("dimval", s.dim);
  showPct("glassval", s.glass);

  const grid = $("grid");
  for (const b of FS_BACKGROUNDS) {
    const btn = document.createElement("button");
    btn.className = "thumb";
    btn.dataset.id = b.id;
    btn.title = b.name;
    btn.innerHTML = `<img alt=""><span></span>`;
    const img = btn.querySelector("img");
    img.src = fsThumbUrl(b);
    if (b.url) img.onerror = () => { img.onerror = null; img.src = b.url; }; // resizer down: use full image
    btn.querySelector("span").textContent = b.name;
    if (b.url) btn.classList.add("fs-remote");
    btn.addEventListener("click", () => { save({ bg: b.id }); mark(b.id); });
    grid.appendChild(btn);
  }
  mark(s.bg);
});

function mark(id) {
  document.querySelectorAll(".thumb").forEach((t) => t.classList.toggle("on", t.dataset.id === id));
  $("random").classList.toggle("on", id === "random");
}
function showPct(id, v) {
  $(id).textContent = Math.round(v * 100) + "%";
}

$("enabled").addEventListener("change", (e) => save({ enabled: e.target.checked }));
$("mascot").addEventListener("change", (e) => save({ mascot: e.target.checked }));
$("celebrate").addEventListener("change", (e) => save({ celebrate: e.target.checked }));
$("stats").addEventListener("change", (e) => save({ stats: e.target.checked }));
$("stickers").addEventListener("change", (e) => save({ stickers: e.target.checked }));
$("souls").addEventListener("change", (e) => save({ souls: e.target.checked }));
$("gothic").addEventListener("change", (e) => save({ gothic: e.target.checked }));
$("focus").addEventListener("change", (e) => save({ focus: e.target.value }));
$("logo").src = FS_ART.logo;
$("logo").onerror = () => { $("logo").replaceWith(Object.assign(document.createElement("h1"), { textContent: "Femme Soule" })); };
$("random").addEventListener("click", () => { save({ bg: "random" }); mark("random"); });
$("dim").addEventListener("input", (e) => {
  const v = parseFloat(e.target.value);
  showPct("dimval", v);
  save({ dim: v });
});
$("glass").addEventListener("input", (e) => {
  const v = parseFloat(e.target.value);
  showPct("glassval", v);
  save({ glass: v });
});
