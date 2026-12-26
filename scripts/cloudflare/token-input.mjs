import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { requireSafe, Refusal } from "./targets.mjs";

const controls = /\p{Cc}/gu;

// Typed or pasted characters echo as * so the owner sees that they registered.
export async function readHidden(
  input = process.stdin,
  output = process.stdout,
) {
  requireSafe(
    input.isTTY,
    "Run in an interactive terminal so the token stays hidden",
  );
  output.write("Paste the token (shown as *), then press Enter: ");
  const reader = createInterface({
    input,
    output: new Writable({ write: (chunk, encoding, done) => done() }),
    terminal: true,
    historySize: 0,
  });
  let shown = 0;
  const mask = (text, key) => {
    if (key?.name === "return" || key?.name === "enter") return;
    const length = reader.line.replace(controls, "").length;
    output.write(
      length > shown
        ? "*".repeat(length - shown)
        : "\b \b".repeat(shown - length),
    );
    shown = length;
  };
  input.on("keypress", mask);
  try {
    const value = await new Promise((resolve, reject) => {
      reader.once("close", () => reject(new Refusal("No value entered")));
      reader.question("", resolve);
    });
    return value.replace(controls, "").trim();
  } finally {
    input.off("keypress", mask);
    reader.close();
    output.write("\n");
  }
}

function powershell(script) {
  return execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-STA", "-Command", script],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
}

// The value only travels over the child's stdout, never its arguments.
export function windowsClipboard(run = powershell) {
  return {
    read() {
      try {
        return run("Get-Clipboard -Raw").trim();
      } catch {
        throw new Refusal("Could not read the clipboard. Use --prompt.");
      }
    },
    clear() {
      run(
        "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Clipboard]::Clear()",
      );
    },
  };
}
