(() => {
  const form = document.getElementById("scanForm");
  if (!form) return;

  const urlInput = document.getElementById("url");
  const btn = document.getElementById("scanBtn");
  const error = document.getElementById("error");
  const progress = document.getElementById("progress");

  function setLoading(isLoading) {
    if (btn) btn.disabled = isLoading;
    if (urlInput) urlInput.disabled = isLoading;
    if (progress) progress.hidden = !isLoading;
  }

  function setError(msg) {
    if (!error) return;
    if (!msg) {
      error.hidden = true;
      error.textContent = "";
      return;
    }
    error.hidden = false;
    error.textContent = msg;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    setError(null);

    const url = (urlInput && urlInput.value ? urlInput.value : "").trim();
    if (!/^https?:\/\//i.test(url)) {
      setError("Bitte eine vollständige URL mit http:// oder https:// eingeben.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const details = data && data.details && data.details.fieldErrors && data.details.fieldErrors.url;
        const msg = (details && details[0]) || data.message || data.error || "Scan fehlgeschlagen.";
        setError(msg);
        return;
      }

      const id = data.id;
      if (!id) {
        setError("Scan erfolgreich, aber keine Scan-ID erhalten.");
        return;
      }

      window.open(`/report/${encodeURIComponent(id)}`, "_blank", "noopener");
    } catch (err) {
      setError(err && err.message ? String(err.message) : "Netzwerkfehler.");
    } finally {
      setLoading(false);
    }
  });
})();

