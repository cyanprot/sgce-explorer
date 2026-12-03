import { render, screen, fireEvent } from "@testing-library/react";
import App from "@/App";
import { COLORS } from "@/constants/protein-data";
import { useVariantStore } from "@/store/variantStore";

// Mock 3Dmol.js (requires WebGL, unavailable in jsdom)
vi.mock("3dmol", () => ({
  createViewer: vi.fn(() => ({
    addModel: vi.fn(() => ({
      selectedAtoms: vi.fn(() => [{ x: 10, y: 20, z: 30 }]),
    })),
    setStyle: vi.fn(),
    removeAllModels: vi.fn(),
    removeAllShapes: vi.fn(),
    removeAllLabels: vi.fn(),
    addSphere: vi.fn(),
    addLabel: vi.fn(),
    zoomTo: vi.fn(),
    render: vi.fn(),
    spin: vi.fn(),
    resize: vi.fn(),
    setClickable: vi.fn(),
  })),
}));

// Mock useProteinData to avoid a real fetch
vi.mock("@/hooks/useProteinData", () => ({
  useProteinData: vi.fn(() => ({
    pdbData: "HEADER mock\nATOM 1 N ALA A 1",
    loading: false,
    error: null,
  })),
}));

/**
 * jsdom has no layout: scrollWidth/clientWidth are always 0, so the component's
 * own measurement always reports "nothing to scroll". These helpers fake the
 * metrics the way SequenceViewer.test.tsx does, then fire a scroll event.
 */
function fakeScroll(
  el: HTMLElement,
  { scrollLeft, clientWidth, scrollWidth }: { scrollLeft: number; clientWidth: number; scrollWidth: number },
) {
  Object.defineProperty(el, "scrollLeft", { value: scrollLeft, writable: true, configurable: true });
  Object.defineProperty(el, "clientWidth", { value: clientWidth, configurable: true });
  Object.defineProperty(el, "scrollWidth", { value: scrollWidth, configurable: true });
  fireEvent.scroll(el);
}

// Numbers measured on the live site at a 375px viewport.
const MOBILE = { clientWidth: 327, scrollWidth: 495 };

describe("App tab strip scroll affordance", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    useVariantStore.getState().resetToPatient();
  });

  it("keeps the native scrollbar hidden and still scrolls horizontally", () => {
    render(<App />);
    const strip = screen.getByRole("tablist");
    expect(strip.className).toContain("overflow-x-auto");
    expect(strip.className).toContain("no-scrollbar");
  });

  it("renders left and right fade indicators next to the strip", () => {
    render(<App />);
    expect(screen.getByTestId("tab-scroll-indicator-left")).toBeInTheDocument();
    expect(screen.getByTestId("tab-scroll-indicator-right")).toBeInTheDocument();
  });

  it("puts the fades in a positioned wrapper that holds the tablist", () => {
    render(<App />);
    const strip = screen.getByRole("tablist");
    const wrapper = strip.parentElement!;
    expect(wrapper.className).toContain("relative");
    expect(wrapper).toContainElement(screen.getByTestId("tab-scroll-indicator-left"));
    expect(wrapper).toContainElement(screen.getByTestId("tab-scroll-indicator-right"));
  });

  // The header is what the ResizeObserver measures for --app-header-h. Overlays
  // must be out of flow so the measured height does not move.
  it("fades are decorative overlays: absolute, aria-hidden, click-through", () => {
    render(<App />);
    for (const id of ["tab-scroll-indicator-left", "tab-scroll-indicator-right"]) {
      const fade = screen.getByTestId(id);
      expect(fade.className).toContain("absolute");
      expect(fade.className).toContain("pointer-events-none");
      expect(fade.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("fades use explorer-body hex COLORS, not marketing-chrome classes", () => {
    render(<App />);
    // jsdom re-serializes hex as rgb(), so compare against the converted token.
    const n = parseInt(COLORS.bg.slice(1), 16);
    const rgb = `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
    for (const id of ["tab-scroll-indicator-left", "tab-scroll-indicator-right"]) {
      const fade = screen.getByTestId(id);
      expect(fade.getAttribute("style")).toContain(rgb);
      expect(fade.className).not.toMatch(/\b(bg-surface|text-ink|text-action)\b/);
    }
  });

  it("hides the left fade at scroll 0 and shows the right fade when content overflows", () => {
    render(<App />);
    const strip = screen.getByRole("tablist");
    fakeScroll(strip, { scrollLeft: 0, ...MOBILE });
    expect(screen.getByTestId("tab-scroll-indicator-left")).toHaveClass("opacity-0");
    expect(screen.getByTestId("tab-scroll-indicator-right")).not.toHaveClass("opacity-0");
  });

  it("swaps the fades when the strip is scrolled fully right", () => {
    render(<App />);
    const strip = screen.getByRole("tablist");
    fakeScroll(strip, { scrollLeft: 168, ...MOBILE });
    expect(screen.getByTestId("tab-scroll-indicator-left")).not.toHaveClass("opacity-0");
    expect(screen.getByTestId("tab-scroll-indicator-right")).toHaveClass("opacity-0");
  });

  // Desktop: 1232px of strip for 1232px of tabs, so neither fade shows.
  it("shows no fade when the strip does not overflow", () => {
    render(<App />);
    const strip = screen.getByRole("tablist");
    fakeScroll(strip, { scrollLeft: 0, clientWidth: 1232, scrollWidth: 1232 });
    expect(screen.getByTestId("tab-scroll-indicator-left")).toHaveClass("opacity-0");
    expect(screen.getByTestId("tab-scroll-indicator-right")).toHaveClass("opacity-0");
  });

  it("keeps automatic activation on ArrowRight and scrolls the new tab into view", () => {
    render(<App />);
    const tabs = screen.getAllByRole("tab");
    for (const t of tabs) t.scrollIntoView = vi.fn();

    const imprinting = screen.getByRole("tab", { name: "Imprinting" });
    fireEvent.click(imprinting);
    const research = screen.getByRole("tab", { name: "Research" });
    (research.scrollIntoView as ReturnType<typeof vi.fn>).mockClear();

    fireEvent.keyDown(imprinting, { key: "ArrowRight" });
    expect(research).toHaveAttribute("aria-selected", "true");
    expect(research).toHaveAttribute("tabindex", "0");
    expect(research.scrollIntoView).toHaveBeenCalled();
  });

  it("keeps Home and End working", () => {
    render(<App />);
    const first = screen.getByRole("tab", { name: "3D Structure" });
    fireEvent.keyDown(first, { key: "End" });
    expect(screen.getByRole("tab", { name: "Research" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Research" }), { key: "Home" });
    expect(screen.getByRole("tab", { name: "3D Structure" })).toHaveAttribute("aria-selected", "true");
  });
});
