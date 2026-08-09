import BrainGraph from "@/components/BrainGraph";

// The homepage IS the brain. Status first, marketing never. Fills the page.
export default function Home() {
  return (
    <div style={{ height: "calc(100vh - 48px)", display: "flex", flexDirection: "column" }}>
      <div style={{ marginBottom: 12 }}>
        <h2 style={{ fontSize: 20 }}>The brain</h2>
        <p style={{ color: "var(--text-dim)", fontSize: 13, margin: "4px 0 0" }}>
          Live map of every component. Click a node to isolate its connections; click again to open it.
          <span className="data" style={{ marginLeft: 8 }}>vault violet · providers teal · agents ember · tools magenta · control slate</span>
        </p>
      </div>
      <div className="panel" style={{ flex: 1, minHeight: 0, padding: 16, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <BrainGraph />
      </div>
    </div>
  );
}
