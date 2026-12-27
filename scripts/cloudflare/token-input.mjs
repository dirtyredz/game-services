import { execFileSync } from "node:child_process";
import { createInterface, emitKeypressEvents } from "node:readline";
import { requireSafe, Refusal } from "./targets.mjs";

const controls = /\p{Cc}/gu;

// Typed or pasted characters echo as * so the owner sees that they registered.
// Keys are handled here, not by readline's editor, which TERM=dumb turns off.
export async function readHidden(
  input = process.stdin,
  output = process.stdout,
) {
  requireSafe(
    input.isTTY,
    "Run in an interactive terminal so the token stays hidden",
  );
  output.write("Paste the token (shown as *), then press Enter: ");
  let value = "",
    onKey,
    onEnd;
  emitKeypressEvents(input);
  input.setRawMode?.(true);
  try {
    await new Promise((resolve, reject) => {
      onEnd = () => reject(new Refusal("No value entered"));
      onKey = (text, key) => {
        if (key?.name === "return" || key?.name === "enter") resolve();
        else if (key?.ctrl && (key.name === "c" || key.name === "d")) onEnd();
        else if (key?.name === "backspace") {
          if (value) output.write("\b \b");
          value = value.slice(0, -1);
        } else if (text && !/\p{Cc}/u.test(text)) {
          value += text;
          output.write("*".repeat(text.length));
        }
      };
      input.on("keypress", onKey);
      input.once("end", onEnd);
      input.resume();
    });
    return value.trim();
  } finally {
    input.off("keypress", onKey);
    input.off("end", onEnd);
    input.setRawMode?.(false);
    input.pause();
    output.write("\n");
  }
}

export async function waitForEnter(
  message,
  input = process.stdin,
  output = process.stdout,
) {
  requireSafe(input.isTTY, "Run in an interactive terminal to press Enter");
  const reader = createInterface({ input, output });
  try {
    await new Promise((resolve, reject) => {
      reader.once("close", () => reject(new Refusal("Cancelled")));
      reader.question(message + " ", resolve);
    });
  } finally {
    reader.close();
  }
}

const classes = [
  ["space", /\s/],
  ["backslash", /\\/],
  ["colon", /:/],
  ["dot", /\./],
  ["quote", /["'\x60]/],
  ["other", /[^\w\s\\:."'\x60-]/],
];

// Why a value is not a token, or "" if it is. Never quotes the value.
// Cloudflare: 40 characters, or cfat_/cfut_ + 40 + checksum.
export function tokenProblem(value) {
  if (!value) return "Nothing there: got 0 characters.";
  const got = "got " + value.length + " characters";
  if (/login\.mjs/.test(value)) return "That is the command line: " + got + ".";
  if (/^[a-f0-9]{32}$/.test(value))
    return "That is the account ID: " + got + ".";
  if (/^[\w-]{20,200}$/.test(value)) return "";
  const found = classes.filter(([, p]) => p.test(value)).map(([name]) => name);
  return (
    "That does not look like a token: " +
    got +
    (found.length ? " including " + found.join(", ") : "") +
    ". Expected 20-200 letters, digits, _ or -."
  );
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
