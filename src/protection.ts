import { useEffect } from "react";

const pending = new Set<symbol>();
export function canLeaveEditor() {
  return !pending.size || confirm("Odrzucić niezapisane zmiany?");
}
export function useProtection(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const key = Symbol();
    pending.add(key);
    return () => {
      pending.delete(key);
    };
  }, [dirty]);
  useEffect(() => {
    const fn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, [dirty]);
}
