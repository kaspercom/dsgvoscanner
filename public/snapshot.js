(() => {
  const data = window.__DSGVO_SCAN__;
  if (!data || !data.annotations) return;

  const STYLE = `
    #dsgvo-overlay {
      position: fixed; top: 14px; right: 14px; z-index: 2147483647;
      width: 340px; max-height: calc(100vh - 28px);
      background: rgba(15, 23, 42, .92);
      border: 1px solid rgba(255,255,255,.14);
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 18px 60px rgba(0,0,0,.35);
      color: #e7eefc;
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, "Noto Sans", "Liberation Sans", sans-serif;
    }
    #dsgvo-overlay .head { padding: 12px 12px 10px; border-bottom: 1px solid rgba(255,255,255,.10); display:flex; align-items:center; justify-content:space-between; gap:10px; }
    #dsgvo-overlay .title { font-weight: 900; font-size: 13px; }
    #dsgvo-overlay .sub { font-size: 12px; color: rgba(231,238,252,.70); }
    #dsgvo-overlay .body { padding: 12px; overflow:auto; max-height: calc(100vh - 120px); }
    #dsgvo-overlay .sec { margin-bottom: 12px; }
    #dsgvo-overlay .sec h4 { margin: 0 0 8px; font-size: 12px; color: rgba(231,238,252,.80); }
    #dsgvo-overlay .item { display:flex; align-items:center; justify-content:space-between; gap:10px;
      padding: 10px 10px; border-radius: 12px; border: 1px solid rgba(255,255,255,.10);
      background: rgba(0,0,0,.16); cursor:pointer;
    }
    #dsgvo-overlay .item:hover { background: rgba(0,0,0,.24); }
    #dsgvo-overlay .pill { font-size: 11px; font-weight: 900; padding: 5px 8px; border-radius: 999px;
      border: 1px solid rgba(255,255,255,.12); background: rgba(0,0,0,.18);
    }
    #dsgvo-overlay .pill.warn { border-color: rgba(255,204,102,.35); color: rgba(255,204,102,.95); }
    #dsgvo-overlay .pill.info { border-color: rgba(169,184,221,.35); color: rgba(169,184,221,.95); }
    #dsgvo-overlay .pill.bad { border-color: rgba(255,77,109,.35); color: rgba(255,77,109,.95); }
    #dsgvo-overlay .btn { border: 1px solid rgba(255,255,255,.10); background: rgba(0,0,0,.18); color: #e7eefc;
      border-radius: 10px; padding: 7px 10px; font-weight: 800; cursor:pointer;
    }
    #dsgvo-overlay .btn:hover { background: rgba(0,0,0,.26); }
    .dsgvo-highlight { outline: 3px solid rgba(124,92,255,.85) !important; outline-offset: 2px !important; }
  `;

  const styleEl = document.createElement("style");
  styleEl.textContent = STYLE;
  document.documentElement.appendChild(styleEl);

  function pillClass(item) {
    const s = (item.status || "").toUpperCase();
    if (s === "PRÜFEN") return "pill bad";
    if (s === "HINWEIS") return "pill warn";
    return "pill info";
  }

  function findFirstMatch(selectors) {
    for (const s of selectors) {
      const el = document.querySelector(s);
      if (el) return { selector: s, el };
    }
    return null;
  }

  function clearHighlights() {
    document.querySelectorAll(".dsgvo-highlight").forEach((el) => el.classList.remove("dsgvo-highlight"));
  }

  function scrollToEl(el) {
    try {
      el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    } catch {
      // ignore
    }
  }

  const root = document.createElement("div");
  root.id = "dsgvo-overlay";
  root.innerHTML = `
    <div class="head">
      <div>
        <div class="title">DSGVO-Scanner Snapshot</div>
        <div class="sub">${String(data.finalUrl || "").slice(0, 48)}${String(data.finalUrl || "").length > 48 ? "…" : ""}</div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn" id="dsgvo-clear" type="button">Reset</button>
        <button class="btn" id="dsgvo-close" type="button">✕</button>
      </div>
    </div>
    <div class="body">
      <div class="sec">
        <h4>Markierungen (Heuristik)</h4>
        <div id="dsgvo-ann"></div>
      </div>
      <div class="sec">
        <h4>Offene Punkte (Auszug)</h4>
        <div id="dsgvo-open"></div>
        <div style="margin-top:10px;font-size:11px;color:rgba(231,238,252,.65);line-height:1.4">
          Hinweis: Snapshot kann interaktive Banner/Popups nicht 1:1 abbilden. Details im Report/PDF.
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  root.querySelector("#dsgvo-close").addEventListener("click", () => root.remove());
  root.querySelector("#dsgvo-clear").addEventListener("click", () => clearHighlights());

  const ann = root.querySelector("#dsgvo-ann");
  for (const a of data.annotations) {
    const match = findFirstMatch(a.selectorCandidates || []);
    const el = document.createElement("div");
    el.className = "item";
    el.innerHTML = `<div style="font-weight:800;font-size:12px">${a.title}</div><div class="pill info">${match ? "gefunden" : "nicht gefunden"}</div>`;
    el.addEventListener("click", () => {
      clearHighlights();
      if (!match) return;
      match.el.classList.add("dsgvo-highlight");
      scrollToEl(match.el);
    });
    ann.appendChild(el);
  }

  const open = root.querySelector("#dsgvo-open");
  (data.openFindings || []).slice(0, 10).forEach((f) => {
    const el = document.createElement("div");
    el.className = "item";
    el.innerHTML = `<div style="font-weight:800;font-size:12px">${f.title}</div><div class="${pillClass(f)}">${f.status}</div>`;
    el.addEventListener("click", () => {
      // open the full report anchor in new tab
      window.open(`/report/${encodeURIComponent(data.scanId)}#finding-${encodeURIComponent(f.id)}`, "_blank", "noopener");
    });
    open.appendChild(el);
  });
})();

