import { useEffect, useRef, useState } from "react";

export function useResource(key, read) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState(null);
  useEffect(() => {
    if (key == null) return;
    const controller = new AbortController();
    Promise.resolve().then(() => read(controller.signal)).then(
      data => { if (!controller.signal.aborted) setState({ key, revision, data }); },
      error => { if (!controller.signal.aborted) setState({ key, revision, error }); },
    );
    return () => controller.abort();
  }, [key, read, revision]);
  const sameKey = key != null && state?.key === key;
  const current = sameKey && (state.revision === revision || state.data !== undefined) ? state : null;
  return { ...current, loading: key != null && !current, reload: () => setRevision(x => x + 1) };
}

export function useAction() {
  const active = useRef(false);
  const [state, setState] = useState({});
  async function run(work, success) {
    if (active.current) return;
    active.current = true;
    setState({ busy: true });
    try {
      const result = await work();
      setState({ result, success: typeof success === "function" ? success(result) : success });
    } catch (error) {
      setState({ error });
    } finally {
      active.current = false;
    }
  }
  return { ...state, run };
}

export function saveDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
