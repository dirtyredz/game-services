import { execFileSync } from "node:child_process";
import { emitKeypressEvents } from "node:readline";
import { requireSafe, Refusal } from "./deployment/targets.mjs";

// Reads one line in raw mode: the terminal echoes nothing, so only the prompt
// and one mask per character (if any) reach the screen. Keys are handled here,
// not by readline's editor, which echoes and which TERM=dumb turns off.
async function readKeys(input, output, { prompt, mask, cancelled }) {
  output.write(prompt);
  let value = "",
    onKey,
    onEnd;
  emitKeypressEvents(input);
  input.setRawMode?.(true);
  try {
    await new Promise((resolve, reject) => {
      onEnd = () => reject(new Refusal(cancelled));
      onKey = (text, key) => {
        if (key?.name === "return" || key?.name === "enter") resolve();
        else if (key?.ctrl && (key.name === "c" || key.name === "d")) onEnd();
        else if (key?.name === "backspace") {
          if (value && mask) output.write("\b \b");
          value = value.slice(0, -1);
        } else if (text && !/\p{Cc}/u.test(text)) {
          value += text;
          output.write(mask.repeat(text.length));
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

// Typed or pasted characters echo as * so the owner sees that they registered.
export async function readHidden(
  input = process.stdin,
  output = process.stdout,
) {
  requireSafe(
    input.isTTY,
    "Run in an interactive terminal so the token stays hidden",
  );
  return readKeys(input, output, {
    prompt: "Paste the token (shown as *), then press Enter: ",
    mask: "*",
    cancelled: "No value entered",
  });
}

// Shows nothing typed or pasted: the token is often on the clipboard here.
export async function waitForEnter(
  message,
  input = process.stdin,
  output = process.stdout,
) {
  requireSafe(input.isTTY, "Run in an interactive terminal to press Enter");
  await readKeys(input, output, {
    prompt: message + " ",
    mask: "",
    cancelled: "Cancelled",
  });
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
  };
}
