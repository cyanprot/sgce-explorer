import { render, screen, fireEvent } from "@testing-library/react";
import { ImprintingPanel } from "./ImprintingPanel";

describe("ImprintingPanel", () => {
  // The diagram has a 440px floor and scrolls sideways on a phone. These two
  // sentences were <text> centred at x=250 of a 500-unit viewBox, so at 375px
  // the reader saw "Not haploinsufficiency. This is a COMPLETE loss" and the
  // rest sat past the visible edge. They are prose, not geometry: they belong
  // outside the scrolling diagram where they wrap to the card.
  it("renders the conclusion sentences outside the scrolling diagram", () => {
    render(<ImprintingPanel />);
    for (const sentence of [
      "Not haploinsufficiency. This is a COMPLETE loss of function.",
      "Gene replacement therapy bypasses both: deliver functional cDNA via AAV",
    ]) {
      const el = screen.getByText(sentence);
      expect(el.closest("svg")).toBeNull();
    }
  });

  it("renders all 3 toggle buttons", () => {
    render(<ImprintingPanel />);
    expect(screen.getByText("Both alleles")).toBeInTheDocument();
    expect(screen.getByText("Paternal (active)")).toBeInTheDocument();
    expect(screen.getByText("Maternal (silenced)")).toBeInTheDocument();
  });

  it("defaults to both alleles visible at full opacity", () => {
    render(<ImprintingPanel />);
    const paternal = screen.getByTestId("paternal-allele");
    const maternal = screen.getByTestId("maternal-allele");
    expect(paternal.getAttribute("opacity")).toBe("1");
    expect(maternal.getAttribute("opacity")).toBe("1");
  });

  it("dims maternal allele when Paternal (active) is clicked", () => {
    render(<ImprintingPanel />);
    fireEvent.click(screen.getByText("Paternal (active)"));
    const paternal = screen.getByTestId("paternal-allele");
    const maternal = screen.getByTestId("maternal-allele");
    expect(paternal.getAttribute("opacity")).toBe("1");
    expect(maternal.getAttribute("opacity")).toBe("0.2");
  });

  it("dims paternal allele when Maternal (silenced) is clicked", () => {
    render(<ImprintingPanel />);
    fireEvent.click(screen.getByText("Maternal (silenced)"));
    const paternal = screen.getByTestId("paternal-allele");
    const maternal = screen.getByTestId("maternal-allele");
    expect(paternal.getAttribute("opacity")).toBe("0.2");
    expect(maternal.getAttribute("opacity")).toBe("1");
  });

  it("renders all 3 InfoCard titles", () => {
    render(<ImprintingPanel />);
    expect(screen.getByText("Imprinting Control Region (ICR)")).toBeInTheDocument();
    expect(screen.getByText("Why this is NOT haploinsufficiency")).toBeInTheDocument();
    expect(screen.getByText("Therapeutic implication (design concept only)")).toBeInTheDocument();
  });

  it("first allele column has right border for visual separation", () => {
    render(<ImprintingPanel />);
    const svgPanel = screen.getByTestId("paternal-allele").closest(".rounded-xl") as HTMLElement;
    expect(svgPanel?.className).toMatch(/border-r/);
  });

  it("shows mutation notation c.108dup in SVG", () => {
    render(<ImprintingPanel />);
    const matches = screen.getAllByText(/c\.108dup/);
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });
});
