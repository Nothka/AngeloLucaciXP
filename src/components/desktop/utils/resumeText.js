// Reflow the single-column résumé from its PDF, keeping dates and headings.
export function resumeParagraphs(items) {
  const lines = [];
  for (const item of items) {
    const text = item.str?.trim();
    if (!text) continue;
    const [, , , , x, y] = item.transform;
    let line = lines.at(-1);
    if (!line || Math.abs(line.y - y) > 2) {
      line = { x, y, height: item.height, text: "" };
      lines.push(line);
    }
    const gap = x - line.end;
    const separator = gap > 25 ? " · " : gap > 1 ? " " : "";
    line.text += separator + text;
    line.end = x + item.width;
  }
  const paragraphs = [];
  for (const line of lines) {
    const previous = paragraphs.at(-1);
    const heading = line.height >= 11.5;
    const start = heading || !previous || previous.heading ||
      line.x > 150 || line.text.startsWith("•") || line.text.includes(" · ") ||
      /^[^:]{1,34}:/.test(line.text) || previous.text.endsWith(".") || (line.x > 80 && previous.x === 72);
    if (start) {
      paragraphs.push({ text: line.text, x: line.x, heading });
    } else if (previous.text.endsWith("-")) {
      previous.text = previous.text.replace(/(?<!user|hands|production)-$/, "") + line.text;
    } else {
      previous.text += " " + line.text;
    }
  }
  return paragraphs;
}
