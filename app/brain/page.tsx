import BrainMap from "@/components/BrainMap";

// The memory globe: what the brain knows and how it's connected. Fills the page.
export default function BrainPage() {
  return (
    <div className="rf-surface rf-memory-page" style={{ height: "calc(100vh - 52px)", display: "flex", flexDirection: "column" }}>
      <div className="rf-page-header" style={{ marginBottom: 14 }}>
        <div className="rf-page-header__copy">
        <p className="rf-kicker">Knowledge vault // semantic topology</p>
        <h2 className="rf-page-title">Memory graph</h2>
        <p style={{ color: "var(--text-dim)", fontSize: 13, margin: "4px 0 0" }}>
          Drag to orbit · scroll or ＋／－ to zoom · <strong>Reset</strong> to recenter · click a node to open it.
        </p>
        </div>
        <span className="rf-chip">VAULT / INDEXED</span>
      </div>
      <div className="panel rf-memory-frame" style={{ flex: 1, minHeight: 0, padding: 0, overflow: "hidden" }}>
        <BrainMap />
      </div>
    </div>
  );
}
