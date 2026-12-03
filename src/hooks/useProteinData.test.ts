import { renderHook, waitFor, act } from "@testing-library/react";
import { useProteinData } from "./useProteinData";

const VALID_PDB = "HEADER    PROTEIN\nATOM      1  N   ALA A   1\n";
const HTML_RESPONSE = "<!DOCTYPE html><html><body>Not Found</body></html>";
const LOCAL_URL = "/data/AF-O43556-F1.pdb";
const REMOTE_URL =
  "https://alphafold.ebi.ac.uk/files/AF-O43556-F1-model_v6.pdb";

/**
 * The hook probes the local copy only in dev builds, so every test has to say
 * which build it is exercising. vitest runs with DEV=true by default; these
 * helpers make the intent explicit and survive a mode change in the config.
 */
function stubDevBuild() {
  vi.stubEnv("DEV", true);
  vi.stubEnv("PROD", false);
}

function stubProdBuild() {
  vi.stubEnv("DEV", false);
  vi.stubEnv("PROD", true);
}

function okResponse(text: string) {
  return Promise.resolve({ ok: true, text: () => Promise.resolve(text) });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("useProteinData", () => {
  it("has correct initial state: loading=true, pdbData=null, error=null", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})), // never resolves
    );
    const { result } = renderHook(() => useProteinData());
    expect(result.current.loading).toBe(true);
    expect(result.current.pdbData).toBeNull();
    expect(result.current.error).toBeNull();
  });

  describe("dev build", () => {
    it("returns PDB data from successful local fetch", async () => {
      stubDevBuild();
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
          if (url === LOCAL_URL) return okResponse(VALID_PDB);
          return Promise.reject(new Error("should not reach remote"));
        }),
      );

      const { result } = renderHook(() => useProteinData());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.pdbData).toBe(VALID_PDB);
      expect(result.current.error).toBeNull();
    });

    it("tries the local path before the AlphaFold CDN and stops there on success", async () => {
      stubDevBuild();
      const fetchMock = vi.fn((url: string) => {
        if (url === LOCAL_URL) return okResponse(VALID_PDB);
        return okResponse(VALID_PDB);
      });
      vi.stubGlobal("fetch", fetchMock);

      const { result } = renderHook(() => useProteinData());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(LOCAL_URL);
      expect(result.current.pdbData).toBe(VALID_PDB);
    });

    it("rejects HTML response from local fetch and falls through to remote", async () => {
      stubDevBuild();
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
          if (url === LOCAL_URL) return okResponse(HTML_RESPONSE);
          if (url === REMOTE_URL) return okResponse(VALID_PDB);
          return Promise.reject(new Error("unexpected URL"));
        }),
      );

      const { result } = renderHook(() => useProteinData());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.pdbData).toBe(VALID_PDB);
      expect(result.current.error).toBeNull();
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("falls back to AlphaFold when local fetch fails", async () => {
      stubDevBuild();
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
          if (url === LOCAL_URL) return Promise.reject(new Error("network error"));
          if (url === REMOTE_URL) return okResponse(VALID_PDB);
          return Promise.reject(new Error("unexpected URL"));
        }),
      );

      const { result } = renderHook(() => useProteinData());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.pdbData).toBe(VALID_PDB);
      expect(result.current.error).toBeNull();
    });

    it("sets error when both local and remote fetches fail", async () => {
      stubDevBuild();
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
          if (url === LOCAL_URL) return Promise.reject(new Error("local failed"));
          if (url === REMOTE_URL) {
            return Promise.resolve({
              ok: false,
              status: 500,
              text: () => Promise.resolve("Internal Server Error"),
            });
          }
          return Promise.reject(new Error("unexpected URL"));
        }),
      );

      const { result } = renderHook(() => useProteinData());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.pdbData).toBeNull();
      expect(result.current.error).toBe("HTTP 500");
    });
  });

  describe("production build", () => {
    it("never requests the local path and fetches AlphaFold directly", async () => {
      stubProdBuild();
      const fetchMock = vi.fn((url: string) => {
        if (url === REMOTE_URL) return okResponse(VALID_PDB);
        return Promise.reject(new Error(`unexpected URL ${url}`));
      });
      vi.stubGlobal("fetch", fetchMock);

      const { result } = renderHook(() => useProteinData());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.pdbData).toBe(VALID_PDB);
      expect(result.current.error).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(REMOTE_URL);
      const requested = fetchMock.mock.calls.map((c) => c[0]);
      expect(requested).not.toContain(LOCAL_URL);
    });

    it("surfaces an HTTP error from AlphaFold", async () => {
      stubProdBuild();
      vi.stubGlobal(
        "fetch",
        vi.fn(() =>
          Promise.resolve({
            ok: false,
            status: 503,
            text: () => Promise.resolve("Service Unavailable"),
          }),
        ),
      );

      const { result } = renderHook(() => useProteinData());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.pdbData).toBeNull();
      expect(result.current.error).toBe("HTTP 503");
    });

    it("rejects a non-PDB body from AlphaFold", async () => {
      stubProdBuild();
      vi.stubGlobal("fetch", vi.fn(() => okResponse(HTML_RESPONSE)));

      const { result } = renderHook(() => useProteinData());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.pdbData).toBeNull();
      expect(result.current.error).toBe("Invalid PDB data received");
    });
  });

  it("retry clears the error and refetches (dev build)", async () => {
    stubDevBuild();
    let attempt = 0;
    const fetchMock = vi.fn((url: string) => {
      if (url === LOCAL_URL) return Promise.reject(new Error("no local copy"));
      attempt += 1;
      if (attempt === 1) {
        return Promise.resolve({
          ok: false,
          status: 500,
          text: () => Promise.resolve("boom"),
        });
      }
      return okResponse(VALID_PDB);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useProteinData());

    await waitFor(() => {
      expect(result.current.error).toBe("HTTP 500");
    });

    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.pdbData).toBe(VALID_PDB);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(attempt).toBe(2);
  });

  it("retry clears the error and refetches (production build)", async () => {
    stubProdBuild();
    let attempt = 0;
    const fetchMock = vi.fn((_url: string) => {
      attempt += 1;
      if (attempt === 1) return Promise.reject(new Error("offline"));
      return okResponse(VALID_PDB);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useProteinData());

    await waitFor(() => {
      expect(result.current.error).toBe("offline");
    });

    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.pdbData).toBe(VALID_PDB);
    });

    expect(result.current.error).toBeNull();
    // Two attempts, both straight to the CDN: no local probe in either.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every((c) => c[0] === REMOTE_URL)).toBe(true);
  });

  it("aborts fetch on unmount without state update errors", async () => {
    let aborted = false;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            aborted = true;
            const err = new DOMException("The operation was aborted.", "AbortError");
            reject(err);
          });
        });
      }),
    );

    const { unmount } = renderHook(() => useProteinData());
    unmount();

    // Give microtasks time to flush
    await new Promise((r) => setTimeout(r, 50));
    expect(aborted).toBe(true);
  });
});
