// Layer 5 surface: renders benchmarks/ from the vault as the "Golden bench"
// leaderboard — a markdown table, not a product.
export default function BenchPage() {
  return (
    <div>
      <h2 style={{ fontSize: 20 }}>Golden bench</h2>
      <p style={{ color: "var(--text-dim)" }}>
        Model grading results from the vault appear here. Seed vault/benchmarks/ and wire a reader.
      </p>
    </div>
  );
}
