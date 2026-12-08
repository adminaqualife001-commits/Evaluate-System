"use client";

import { useState } from "react";

// UI preview only: sample links, nothing is saved yet.
// Reference items are links only: the video or document stays on the company website; the app keeps the title and the link.
type Kind = "doc" | "video";
// `file` set: uploaded to the app (preview: not really uploaded); otherwise `url` is a link to the company website
type Item = { kind: Kind; title: string; url: string; file?: string; dept: string; topic: string };

// Sample links (example.com stands in for your main website)
const SAMPLE: Item[] = [
  { kind: "doc", title: "Customer greeting – 5 steps", url: "https://example.com/training/customer-greeting", dept: "Service", topic: "Customer greeting" },
  { kind: "video", title: "Greeting at the door – demo video", url: "https://example.com/videos/greeting-at-the-door", dept: "Service", topic: "Customer greeting" },
  { kind: "video", title: "Water filter installation", url: "https://example.com/videos/filter-installation", dept: "Service", topic: "Water filter basics" },
  { kind: "doc", title: "Price list 2026", url: "https://example.com/docs/price-list-2026", dept: "Service", topic: "Explaining the price" },
  { kind: "doc", title: "Safety at work rules", url: "https://example.com/docs/safety-rules", dept: "Shared by all", topic: "Safety at work" },
  { kind: "video", title: "Pump installation guide", url: "https://example.com/videos/pump-installation", dept: "Technician", topic: "Pump installation" },
];

const LOOK: Record<Kind, { bg: string; fg: string; open: string; label: string; path: string }> = {
  doc: { bg: "#E0F2FE", fg: "#075985", open: "Open", label: "Document", path: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5" },
  video: { bg: "#FFE8E0", fg: "#B3401F", open: "Watch", label: "Video", path: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM10 9l5 3-5 3z" },
};

const KINDS: [Kind | "all", string][] = [
  ["all", "All"],
  ["doc", "Documents"],
  ["video", "Videos"],
];

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

function KindIcon({ kind }: { kind: Kind }) {
  return (
    <span className="ico" style={{ background: LOOK[kind].bg, color: LOOK[kind].fg }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={LOOK[kind].path} />
      </svg>
    </span>
  );
}

/** `topic` set: only that topic's items (the Documents & videos tab of a topic page). */
/** `showAdd` false: no "Add a link" card (the Source · Document & Video page only lists them). */
export function ReferencePreview({ canManage, department, topic, showAdd = true }: { canManage: boolean; department?: string | null; topic?: string; showAdd?: boolean }) {
  const [kind, setKind] = useState<Kind | "all">("all");
  const [q, setQ] = useState("");
  const [newKind, setNewKind] = useState<Kind>("video");
  const [draft, setDraft] = useState("");
  const [url, setUrl] = useState("");
  const [mode, setMode] = useState<"upload" | "link">("upload");
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<Item[]>([]);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  // Staff and department roles see their department plus shared items
  const all = [...added, ...SAMPLE].filter((x) => (!department || x.dept === department || x.dept === "Shared by all") && (!topic || x.topic === topic));
  const items = all
    .filter((x) => kind === "all" || x.kind === kind)
    .filter((x) => !q.trim() || x.title.toLowerCase().includes(q.trim().toLowerCase()))
    .filter((x) => canManage || !hidden[x.title]);

  return (
    <div className="row" style={{ alignItems: "flex-start" }}>
      <div style={{ flex: "3 1 600px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
        <section className="card" style={{ padding: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <input className="in" placeholder="Search title…" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: "1 1 200px" }} />
          {!department && (
            <select className="in" aria-label="Department">
              <option>All departments</option>
              <option>Service</option>
              <option>Technician</option>
              <option>Shared by all</option>
            </select>
          )}
          {!topic && (
          <select className="in" aria-label="Topic">
            <option>All topics</option>
            <option>Customer greeting</option>
            <option>Water filter basics</option>
            <option>Explaining the price</option>
            <option>Safety at work</option>
          </select>
          )}
          <div role="group" aria-label="Type" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {KINDS.map(([k, label]) => (
              <button key={k} type="button" className={kind === k ? "seg on" : "seg"} onClick={() => setKind(k)}>
                {label}
              </button>
            ))}
          </div>
        </section>
        <div className="ref-grid">
          {items.map((it) => {
            const h = !!hidden[it.title];
            return (
              <article key={it.title} className="card pad col" style={{ gap: 12, opacity: h ? 0.55 : 1 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <KindIcon kind={it.kind} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.35 }}>{it.title}</div>
                    <div className="lbl small" style={{ marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.file ?? it.url}>
                      {LOOK[it.kind].label} · {it.file ? `uploaded file ${it.file}` : `link to ${hostOf(it.url)}`}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <span className="tag b">{it.dept}</span>
                  <span className="tag" style={{ background: "#F1F5F9", color: "#475569" }}>
                    {it.topic}
                  </span>
                  {h && <span className="tag r">Hidden from staff</span>}
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
                  {it.file ? (
                    <button type="button" className="btnp" style={{ height: 38, flex: 1 }} title="Preview: uploads are not saved yet">
                      {LOOK[it.kind].open}
                    </button>
                  ) : (
                    <a href={it.url} target="_blank" rel="noopener noreferrer" className="btnp" style={{ height: 38, flex: 1 }}>
                      {LOOK[it.kind].open} ↗
                    </a>
                  )}
                  {canManage && (
                    <button type="button" className="btn" style={{ height: 38 }} onClick={() => setHidden({ ...hidden, [it.title]: !h })}>
                      {h ? "Show" : "Hide"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {items.length === 0 && <div className="card empty-state">{topic ? "No documents or videos for this topic yet." : "Nothing found."}</div>}
        </div>
      </div>

      {canManage && showAdd && (
        <aside style={{ flex: "1 1 320px", minWidth: 0 }}>
          <section className="card pad col" style={{ gap: 14 }}>
            <h2>+ Add video or document</h2>
            <div role="group" aria-label="How to add" style={{ display: "flex", gap: 6 }}>
              <button type="button" className={mode === "upload" ? "seg on" : "seg"} onClick={() => { setMode("upload"); setErr(null); }}>
                Upload file
              </button>
              <button type="button" className={mode === "link" ? "seg on" : "seg"} onClick={() => { setMode("link"); setErr(null); }}>
                Add link
              </button>
            </div>
            {mode === "upload" ? (
              <div className="drop">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0284C7" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
                </svg>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{file ? file.name : "Choose a video or document"}</div>
                <label className="btn" style={{ height: 36, cursor: "pointer" }}>
                  {file ? "Choose another file" : "Choose file"}
                  <input
                    type="file"
                    hidden
                    accept="video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setErr(null);
                      setFile({ name: f.name, size: f.size });
                      setNewKind(f.type.startsWith("video/") ? "video" : "doc");
                      if (!draft.trim()) setDraft(f.name.replace(/\.[^.]+$/, ""));
                    }}
                  />
                </label>
                <div className="lbl small">{file ? `${(file.size / 1048576).toFixed(1)} MB` : "Video (MP4), PDF, Word, Excel, PowerPoint or picture · up to 200 MB"}</div>
              </div>
            ) : (
              <>
                <div className="lbl small">Paste the link to the video or document, e.g. on the company website or YouTube.</div>
                <label className="field">
                  Link
                  <input className="in" type="url" value={url} onChange={(e) => { setUrl(e.target.value); setErr(null); }} placeholder="https://…" />
                </label>
              </>
            )}
            <div className="field">
              Type
              <div role="group" aria-label="Type" style={{ display: "flex", gap: 6 }}>
                <button type="button" className={newKind === "video" ? "seg on" : "seg"} onClick={() => setNewKind("video")}>
                  Video
                </button>
                <button type="button" className={newKind === "doc" ? "seg on" : "seg"} onClick={() => setNewKind("doc")}>
                  Document
                </button>
              </div>
            </div>
            <label className="field">
              Title
              <input className="in" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Greeting at the door – demo" />
            </label>
            <label className="field">
              For
              <select className="in">
                <option>Service</option>
                <option>Technician</option>
                <option>Shared by all departments</option>
              </select>
            </label>
            {!topic && (
            <label className="field">
              Topic (optional)
              <select className="in">
                <option>Customer greeting</option>
                <option>Water filter basics</option>
                <option>Explaining the price</option>
                <option>No topic</option>
              </select>
            </label>
            )}
            <div className="lbl small">Items with a topic show as “Read or watch first” on that topic&apos;s quiz.</div>
            {err && <div className="sr small">{err}</div>}
            <button
              type="button"
              className="btnp"
              onClick={() => {
                if (mode === "upload" && !file) return setErr("Choose a file first.");
                if (mode === "upload" && file && file.size > 200 * 1048576) return setErr("The file is bigger than 200 MB. Put long videos on the website and add a link instead.");
                if (mode === "link" && !/^https?:\/\/\S+\.\S+/.test(url.trim())) return setErr("Paste a full link that starts with https://");
                if (!draft.trim()) return setErr("Give it a title staff will understand.");
                setAdded([
                  { kind: newKind, title: draft.trim(), url: mode === "link" ? url.trim() : "", file: mode === "upload" ? file?.name : undefined, dept: department ?? "Service", topic: topic ?? "Customer greeting" },
                  ...added,
                ]);
                setDraft("");
                setUrl("");
                setFile(null);
              }}
            >
              {mode === "upload" ? "Upload" : "Add link"}
            </button>
            <div className="lbl small">Preview: nothing is uploaded or saved yet.</div>
          </section>
        </aside>
      )}
    </div>
  );
}
