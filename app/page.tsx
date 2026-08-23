import BrainGraph from "@/components/BrainGraph";
import { SYSTEM_LINKS, SYSTEM_NODES } from "@/lib/system-map";

// The homepage IS the brain. Status first, marketing never. Fills the page.
export default function Home() {
  return (
    <div className="rf-brain-page" style={{ height: "calc(100vh - 52px)", display: "flex", flexDirection: "column" }}>
      <div className="rf-page-header" style={{ marginBottom: 14 }}>
        <div className="rf-page-header__copy">
          <p className="rf-kicker">System topology // live telemetry</p>
          <h2 className="rf-page-title">The brain</h2>
          <p style={{ color: "var(--text-dim)", fontSize: 13, margin: "6px 0 0" }}>Drag to pan · scroll or ＋／－ to zoom · select a system to inspect its live status and data flows.</p>
        </div>
        <div className="rf-chip"><span className="rf-status rf-status--online">{SYSTEM_NODES.length} systems · {SYSTEM_LINKS.length} flows</span></div>
      </div>
      <div className="panel rf-brain-frame" style={{ flex: 1, minHeight: 0, padding: 0, display: "flex", overflow: "hidden" }}>
        <BrainGraph />
      </div>
    </div>
  );
}
