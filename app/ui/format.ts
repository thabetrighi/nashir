// Markdown formatting for the editor: pure functions over the text and the
// selection (UTF-16 offsets, as the input reports them).

export interface Edit {
  text: string;
  start: number;
  end: number;
}

interface Selection {
  start: number;
  end: number;
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));

/** Wraps the selection in `before` / `after` (removing them when already there); with no selection, inserts `placeholder` between them, selected. */
export function wrap(text: string, sel: Selection, before: string, after: string, placeholder: string): Edit {
  const start = clamp(Math.min(sel.start, sel.end), text.length);
  const end = clamp(Math.max(sel.start, sel.end), text.length);
  const chosen = text.slice(start, end);
  // Already wrapped just outside the selection: unwrap.
  if (text.slice(start - before.length, start) === before && text.slice(end, end + after.length) === after && start >= before.length) {
    return {
      text: text.slice(0, start - before.length) + chosen + text.slice(end + after.length),
      start: start - before.length,
      end: end - before.length,
    };
  }
  // Already wrapped inside the selection: unwrap.
  if (chosen.length >= before.length + after.length && chosen.startsWith(before) && chosen.endsWith(after)) {
    const inner = chosen.slice(before.length, chosen.length - after.length);
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }
  const body = chosen || placeholder;
  const out = text.slice(0, start) + before + body + after + text.slice(end);
  return { text: out, start: start + before.length, end: start + before.length + body.length };
}

/** The start and end offsets of the lines the selection touches. */
function lineSpan(text: string, sel: Selection): [number, number] {
  const lo = clamp(Math.min(sel.start, sel.end), text.length);
  const hi = clamp(Math.max(sel.start, sel.end), text.length);
  const from = text.lastIndexOf("\n", lo - 1) + 1;
  // A selection ending at the start of a line does not take that line.
  const stop = hi > lo && text[hi - 1] === "\n" ? hi - 1 : hi;
  const nl = text.indexOf("\n", stop);
  return [from, nl < 0 ? text.length : nl];
}

function mapLines(text: string, sel: Selection, change: (lines: string[]) => string[]): Edit {
  const [from, to] = lineSpan(text, sel);
  const lines = text.slice(from, to).split("\n");
  const next = change(lines).join("\n");
  return { text: text.slice(0, from) + next + text.slice(to), start: from, end: from + next.length };
}

/** Puts `prefix` on each selected line, or takes it off when every one has it. */
export function linePrefix(text: string, sel: Selection, prefix: string): Edit {
  return mapLines(text, sel, (lines) => {
    const all = lines.every((l) => l.startsWith(prefix) || !l.trim());
    return lines.map((l) => (!l.trim() ? l : all ? l.slice(prefix.length) : prefix + l));
  });
}

/** A heading level cycle: none → # → ## → ### → none. */
export function heading(text: string, sel: Selection): Edit {
  return mapLines(text, sel, (lines) =>
    lines.map((l) => {
      const m = /^(#{1,6})\s+/.exec(l);
      if (!m) return `# ${l}`;
      return m[1].length >= 3 ? l.slice(m[0].length) : `#${l}`;
    }),
  );
}

/** Numbers the selected lines (or removes the numbers). */
export function ordered(text: string, sel: Selection): Edit {
  return mapLines(text, sel, (lines) => {
    const numbered = lines.every((l) => /^\d+\.\s/.test(l) || !l.trim());
    let n = 0;
    return lines.map((l) => {
      if (!l.trim()) return l;
      if (numbered) return l.replace(/^\d+\.\s/, "");
      n += 1;
      return `${n}. ${l}`;
    });
  });
}

/** Inserts `block` on lines of its own at the caret (or in place of the selection). */
export function insertBlock(text: string, sel: Selection, block: string, caretInBlock?: [number, number]): Edit {
  const start = clamp(Math.min(sel.start, sel.end), text.length);
  const end = clamp(Math.max(sel.start, sel.end), text.length);
  const before = text.slice(0, start);
  const after = text.slice(end);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const tail = after === "" || after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const offset = before.length + lead.length;
  const out = before + lead + block + tail + after;
  const [a, b] = caretInBlock ?? [block.length, block.length];
  return { text: out, start: offset + a, end: offset + b };
}

/** `[text](https://)` around the selection, with the address selected. */
export function link(text: string, sel: Selection, placeholder: string, image = false): Edit {
  const start = clamp(Math.min(sel.start, sel.end), text.length);
  const end = clamp(Math.max(sel.start, sel.end), text.length);
  const label = text.slice(start, end) || placeholder;
  const lead = image ? "![" : "[";
  const out = `${text.slice(0, start)}${lead}${label}](https://)${text.slice(end)}`;
  const urlStart = start + lead.length + label.length + 2;
  return { text: out, start: urlStart, end: urlStart + "https://".length };
}

export const TABLE = "| A | B | C |\n| --- | --- | --- |\n|   |   |   |";
export const DIAGRAM = "```mermaid\nflowchart LR\n    A[Start] --> B[End]\n```";
export const CODE_BLOCK = "```\n\n```";
