import { describe, expect, it } from "vitest";
import { resumeParagraphs } from "./resumeText";

const line = (str, y, x = 72, height = 10) => ({
  str, height, transform: [1, 0, 0, 1, x, y], width: str.length * 5,
});

describe("résumé text view", () => {
  it("reflows wrapped words and keeps section boundaries", () => {
    const result = resumeParagraphs([
      line("Summary", 500, 72, 12),
      line("Building user-", 482, 89),
      line("centric inter-", 469),
      line("faces.", 456),
      line("Experience", 430, 72, 12),
    ]);
    expect(result.map(item => item.text)).toEqual(["Summary", "Building user-centric interfaces.", "Experience"]);
    expect(result[0].heading).toBe(true);
  });

  it("keeps dates with employers and separates skills and bullets", () => {
    const result = resumeParagraphs([
      line("Example", 480, 89), line("2025", 480, 410),
      line("•", 468, 98), line("Created", 467, 107), line("dashboards.", 455, 107),
      line("Frontend: React", 425), line("Tools: Git", 410),
    ]);
    expect(result.map(item => item.text)).toEqual(["Example · 2025", "• Created dashboards.", "Frontend: React", "Tools: Git"]);
  });
});
