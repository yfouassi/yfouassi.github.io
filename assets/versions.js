// Affiche la dernière version publiée sur GitHub, sans modifier les pages à chaque sortie.
// La version écrite dans la page reste affichée si GitHub ne répond pas, si elle est déjà
// la plus récente, ou si la nouvelle publication n'a pas encore tous ses fichiers.
(() => {
  const OWNER = "https://github.com/yfouassi/";
  const KEEP_MS = 30 * 60 * 1000; // GitHub limite les lectures à 60 par heure et par visiteur.

  // YTask a son propre dépôt, avec des étiquettes « v1.2.3 » ; les autres partagent « downloads ».
  const source = id => id === "ytask" ? { repo: "ytask-releases", prefix: "v" } : { repo: "downloads", prefix: id + "-v" };

  const isNewer = (a, b) => {
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };

  const size = bytes => {
    const mo = bytes / 1048576;
    return mo.toLocaleString("fr-FR", { maximumFractionDigits: mo < 10 ? 1 : 0 }) + " Mo";
  };

  const pending = {};
  const releases = repo => pending[repo] ??= (async () => {
    const key = "yf-versions-" + repo;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && Date.now() - saved.at < KEEP_MS && saved.at <= Date.now()) return saved.list;
    } catch {}
    const reply = await fetch(`https://api.github.com/repos/yfouassi/${repo}/releases?per_page=100`);
    if (!reply.ok) throw new Error("GitHub " + reply.status);
    const list = (await reply.json()).filter(r => !r.draft && !r.prerelease).map(r => ({
      tag: r.tag_name,
      files: r.assets.filter(a => a.state === "uploaded").map(a => ({ name: a.name, size: a.size, url: a.browser_download_url })),
    }));
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), list })); } catch {}
    return list;
  })();

  const update = async (id, root) => {
    const label = root.querySelector(".meta b, .app-meta b");
    const current = label?.textContent.trim().replace(/^v/, "");
    if (!/^\d+(\.\d+)*$/.test(current ?? "")) return;
    const { repo, prefix } = source(id);
    const links = [...root.querySelectorAll(`a[href^="${OWNER}${repo}/releases/download/"]`)];
    const systems = label.parentElement.textContent;

    const newer = (await releases(repo))
      .filter(r => r.tag.startsWith(prefix) && /^\d+(\.\d+)*$/.test(r.tag.slice(prefix.length)))
      .map(r => ({ version: r.tag.slice(prefix.length), files: r.files }))
      .filter(r => isNewer(r.version, current))
      .sort((a, b) => isNewer(a.version, b.version) ? -1 : 1);

    for (const { version, files } of newer) {
      const found = links.map(a => {
        const name = a.href.split("/").pop().replaceAll(current, version);
        return files.find(f => f.name === name && f.url.startsWith(OWNER + repo + "/releases/download/"));
      });
      const complete = links.length
        ? found.every(Boolean)
        : [["Windows", ".exe"], ["Android", ".apk"]].every(([system, ext]) => !systems.includes(system) || files.some(f => f.name.endsWith(ext)));
      if (!complete) continue;

      links.forEach((a, i) => {
        a.href = found[i].url;
        const small = a.querySelector("small");
        if (small) small.textContent = small.textContent.replace(/[\d,.]+\s*Mo/, size(found[i].size));
      });
      for (const e of [label, ...root.querySelectorAll(".pill")]) if (e.textContent.trim() === "v" + current) e.textContent = "v" + version;
      return;
    }
  };

  const page = location.pathname.match(/^\/apps\/([a-z]+)\//)?.[1];
  const targets = page ? [[page, document.querySelector("main")]] : [
    ...[...document.querySelectorAll('a.app[href^="/apps/"]')].map(e => [e.getAttribute("href").split("/")[2], e]),
    ...[...document.querySelectorAll("section.app[id]")].map(e => [e.id, e]),
  ];
  for (const [id, root] of targets) if (root) update(id, root).catch(() => {});
})();
