import { useEffect, useState } from "react";
import { BookOpen, ChevronDown, ChevronRight, ExternalLink, Cpu, ShieldAlert } from "lucide-react";
import bundledDiary from "../data/reine-diary.json";
import type { DiaryBlock, DiaryDocument, DiaryEntry } from "../../api/reine-diary";

const initialDiary = bundledDiary as DiaryDocument;

function renderDiaryBlock(block: DiaryBlock, idx: number) {
  switch (block.type) {
    case "paragraph":
      return (
        <p key={idx} className="diary-paragraph">
          {block.text}
        </p>
      );
    case "heading":
      return block.level === 4 ? (
        <h4 key={idx} className="diary-subheading-h4">
          {block.text}
        </h4>
      ) : (
        <h3 key={idx} className="diary-subheading-h3">
          {block.text}
        </h3>
      );
    case "callout": {
      const tone = block.tone || "cyan";
      return (
        <div key={idx} className={`lab-note-box ${tone === "gray" ? "violet" : tone} diary-callout`}>
          <span className="lab-note-header font-mono">
            {block.icon ? `${block.icon} ` : ""}
            {block.title || "// LAB NOTE"}
          </span>
          <p>{block.text}</p>
        </div>
      );
    }
    case "list":
      return block.ordered ? (
        <ol key={idx} className="diary-list diary-list-ordered">
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ol>
      ) : (
        <ul key={idx} className="diary-list">
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    case "equation":
      return (
        <div key={idx} className="formula-box diary-equation-box">
          {block.label && <span className="formula-label">{block.label}</span>}
          <pre className="diary-equation-pre font-mono">{block.latex}</pre>
        </div>
      );
    case "code":
      return (
        <div key={idx} className="diary-code-wrap">
          {block.caption && (
            <div className="diary-code-caption font-mono">
              // {block.caption} {block.language ? `[${block.language}]` : ""}
            </div>
          )}
          <pre className="diary-code-block font-mono">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case "toggle":
      return (
        <details key={idx} className="diary-nested-toggle">
          <summary className="diary-nested-summary font-mono">{block.summary}</summary>
          <div className="diary-nested-body">
            {block.text && <p className="diary-paragraph">{block.text}</p>}
            {block.items && block.items.length > 0 && (
              <ul className="diary-file-list font-mono">
                {block.items.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            )}
            {block.code && (
              <pre className="diary-code-block font-mono">
                <code>{block.code}</code>
              </pre>
            )}
          </div>
        </details>
      );
    default:
      return null;
  }
}

function DiaryEntryToggle({
  entry,
  defaultOpen,
}: {
  entry: DiaryEntry;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <article className={`diary-entry-card ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className="diary-entry-toggle"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <span className="diary-entry-chevron" aria-hidden="true">
          {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </span>
        <span className="diary-entry-date font-mono">{entry.date}</span>
        <span className="diary-entry-title">{entry.title}</span>
      </button>

      {open && (
        <div className="diary-entry-body">
          {entry.disclaimer && (
            <div className="diary-disclaimer-box" role="note" aria-label="Authorship disclaimer">
              <div className="diary-disclaimer-header font-mono">
                <ShieldAlert size={14} />
                <span>// DISCLAIMER: {entry.disclaimer.label}</span>
              </div>
              <p>{entry.disclaimer.text}</p>
            </div>
          )}

          {(entry.hardware || entry.workspaceUrl) && (
            <div className="diary-meta-strip font-mono">
              {entry.hardware && (
                <span className="diary-meta-item">
                  <Cpu size={13} /> {entry.hardware}
                </span>
              )}
              {entry.workspaceUrl && (
                <a
                  className="diary-meta-link"
                  href={entry.workspaceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  workspace folder <ExternalLink size={12} />
                </a>
              )}
            </div>
          )}

          <div className="diary-blocks">
            {entry.blocks.map((block, idx) => renderDiaryBlock(block, idx))}
          </div>
        </div>
      )}
    </article>
  );
}

export default function ReinePostDefenseDiary() {
  const [diary, setDiary] = useState<DiaryDocument>(initialDiary);
  const [syncState, setSyncState] = useState<"bundled" | "live">("bundled");

  useEffect(() => {
    let active = true;
    if (typeof window === "undefined" || typeof fetch !== "function") {
      return;
    }
    fetch("/api/reine-diary", { headers: { Accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DiaryDocument | null) => {
        if (active && data && Array.isArray(data.entries) && data.entries.length > 0) {
          setDiary(data);
          setSyncState("live");
        }
      })
      .catch(() => {
        // Keep bundled fallback seamlessly in local dev / offline / unit tests
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="reine-diary-shell">
      <div className="diary-intro-card">
        <div className="diary-intro-top font-mono">
          <span className="diary-kicker">
            <BookOpen size={14} /> // POST-DEFENSE RESEARCH DIARY (MIGRATED FROM NOTION)
          </span>
          <span className="diary-sync-badge">
            {diary.entries.length} ENTRIES // {syncState === "live" ? "LIVE API" : "SNAPSHOT"}
          </span>
        </div>
        <p className="diary-intro-text">
          {diary.intro}{" "}
          {diary.oshiLink && (
            <a href={diary.oshiLink.url} target="_blank" rel="noreferrer" className="diary-oshi-link">
              ({diary.oshiLink.label})
            </a>
          )}
        </p>
      </div>

      <div className="diary-entries-stack">
        {diary.entries.map((entry, idx) => (
          <DiaryEntryToggle
            key={entry.id}
            entry={entry}
            defaultOpen={idx === diary.entries.length - 1}
          />
        ))}
      </div>
    </div>
  );
}
