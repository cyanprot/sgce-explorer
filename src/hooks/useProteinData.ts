import { useState, useEffect, useCallback } from "react";
import { isPdbData } from "@/utils/isPdbData";

const ALPHAFOLD_URL =
  "https://alphafold.ebi.ac.uk/files/AF-O43556-F1-model_v6.pdb";

const LOCAL_PDB_URL = "/data/AF-O43556-F1.pdb";

/**
 * Minimal typing for the one build flag this hook reads. This repo's tsconfig
 * pins `types` to ["vitest/globals"], so vite/client's ImportMeta augmentation
 * is not in scope. The shapes below match vite/client exactly, so adding
 * "vite/client" to tsconfig (or a src/vite-env.d.ts) later merges without
 * conflict. The literal `import.meta.env.DEV` expression must be kept as is:
 * Vite substitutes it at build time and Vitest rewrites it so `vi.stubEnv` can
 * drive it. Any cast around it defeats both.
 */
declare global {
  interface ImportMetaEnv {
    DEV: boolean;
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

interface UseProteinDataResult {
  pdbData: string | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

/**
 * Fetches the AlphaFold predicted structure for SGCE (O43556).
 *
 * In dev the local copy under public/data/ is tried first: `npm run fetch-pdb`
 * puts it there, which makes the viewer start instantly and keeps working
 * offline. Production skips that request. public/data/ is gitignored and never
 * ships, so a deployed build could only ever get a 404 from it, costing every
 * visitor a wasted round trip before the 3D viewer could start and logging a
 * console error on each page load. Production goes straight to the AlphaFold
 * CDN, which was always the path that actually served the structure.
 */
export function useProteinData(): UseProteinDataResult {
  const [pdbData, setPdbData] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const retry = useCallback(() => {
    // Clear the previous failure up front. Without this the error banner stayed
    // on screen through the whole retry, so a retry that succeeded still looked
    // like a failure until something else re-rendered.
    setError(null);
    setLoading(true);
    setRetryCount((c) => c + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchPDB() {
      try {
        // Dev only: see the note on the hook above.
        if (import.meta.env.DEV) {
          const localRes = await fetch(LOCAL_PDB_URL, {
            signal: controller.signal,
          }).catch(() => null);

          if (localRes?.ok) {
            const text = await localRes.text();
            if (isPdbData(text)) {
              setPdbData(text);
              setLoading(false);
              return;
            }
          }
        }

        const res = await fetch(ALPHAFOLD_URL, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!isPdbData(text)) throw new Error("Invalid PDB data received");
        setPdbData(text);
      } catch (e: any) {
        if (e.name !== "AbortError") {
          setError(e.message || "Failed to fetch PDB");
        }
      } finally {
        setLoading(false);
      }
    }

    fetchPDB();
    return () => controller.abort();
  }, [retryCount]);

  return { pdbData, loading, error, retry };
}
