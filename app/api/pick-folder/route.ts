import { NextResponse } from "next/server";
import { spawn } from "child_process";
import { resolveAllowedPath } from "@/lib/filesystem-security";

export const runtime = "nodejs";

// POST /api/pick-folder — opens the OS-native folder chooser on the machine
// running the server (your Mac in local dev) and returns the absolute path.
// Browsers can't read real filesystem paths, so we shell out to the native
// dialog: Finder on macOS, File Explorer on Windows, zenity on Linux.
// Local-only by nature (the dialog appears on the server host's desktop).
export async function POST() {
  try {
    const path = await nativePick();
    if (!path) return NextResponse.json({ canceled: true });
    const allowed = resolveAllowedPath(path);
    if (!allowed) return NextResponse.json({ error: "selected directory is outside AGENT_OS_ALLOWED_ROOTS" }, { status: 403 });
    return NextResponse.json({ path: allowed });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

function nativePick(): Promise<string | null> {
  if (process.platform === "darwin") {
    return run("osascript", ["-e", 'POSIX path of (choose folder with prompt "Select a folder for Claude")'],
      (out) => out.trim().replace(/\/$/, ""));
  }
  if (process.platform === "win32") {
    const ps =
      "Add-Type -AssemblyName System.Windows.Forms; " +
      "$d = New-Object System.Windows.Forms.FolderBrowserDialog; " +
      "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.SelectedPath }";
    return run("powershell", ["-NoProfile", "-STA", "-Command", ps], (out) => out.trim());
  }
  return run("zenity", ["--file-selection", "--directory", "--title=Select a folder for Claude"], (out) => out.trim());
}

function run(cmd: string, args: string[], parse: (stdout: string) => string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args);
    let out = "";
    let err = "";
    const timer = setTimeout(() => { child.kill(); resolve(null); }, 300_000); // give the user time to pick
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(e.message.includes("ENOENT") ? `${cmd} not available for a native folder dialog` : e.message));
    });
    child.on("close", () => {
      clearTimeout(timer);
      const p = parse(out);
      resolve(p || null); // empty stdout = user canceled (osascript exits -128, dialogs return empty)
    });
  });
}
