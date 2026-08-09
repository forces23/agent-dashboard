// Generation endpoints are tool cards with job queues, not chat panels:
// submit prompt -> poll -> display artifact. Video renders should require a
// Discord approval before submission (they cost real money).
export default function ToolsPage() {
  return (
    <div>
      <h2 style={{ fontSize: 20 }}>Generation tools</h2>
      <p style={{ color: "var(--text-dim)" }}>
        Image and video job cards land here once the APIs are configured in .env (see /api/jobs/*).
      </p>
    </div>
  );
}
