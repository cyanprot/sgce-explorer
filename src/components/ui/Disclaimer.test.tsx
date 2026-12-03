import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { Disclaimer } from "./Disclaimer";

describe("Disclaimer", () => {
  it("renders the heading", () => {
    render(<Disclaimer />);
    expect(screen.getByText("What this site is, and what it is not")).toBeInTheDocument();
  });

  // A JSX {" "} that used to separate a bold run from an em dash was left in
  // place when the dash became a period, so the safety copy rendered
  // "genetic counsellor . They can see ...". The notice sits on every tab.
  it("leaves no space between a word and the punctuation that follows it", () => {
    const { container } = render(<Disclaimer />);
    const text = container.textContent ?? "";
    const stray = [...text.matchAll(/\S\s+[.,;:!?](?=\s|$)/g)].map((m) => m[0]);
    expect(stray).toEqual([]);
  });

  it("closes the counsellor sentence with no leading space", () => {
    const { container } = render(<Disclaimer />);
    expect(container.textContent).toContain("genetic counsellor. They can see");
  });
});
