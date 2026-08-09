import BrainMap from "@/components/BrainMap";

// The memory globe: what the brain knows and how it's connected. Fills the page.
export default function BrainPage() {
  return (
    <div style={{ height: "calc(100vh - 48px)", display: "flex", flexDirection: "column" }}>
      <div style={{ marginBottom: 12 }}>
        <h2 style={{ fontSize: 20 }}>Memory graph</h2>
        <p style={{ color: "var(--text-dim)", fontSize: 13, margin: "4px 0 0" }}>
          Drag to orbit · scroll or ＋／－ to zoom · <strong>Reset</strong> to recenter · click a node to open it.
        </p>
      </div>
      <div className="panel" style={{ flex: 1, minHeight: 0, padding: 0, overflow: "hidden" }}>
        <BrainMap />
      </div>
    </div>
  );
}
