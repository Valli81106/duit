import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { JournalDraft } from "./draft";
import { getJournal, saveJournal, subscribeJournal } from "./repository";
const drafts = new Map<string, JournalDraft>();
export async function flushJournalDrafts(): Promise<void> {
  await Promise.all([...drafts.values()].map((draft) => draft.flush()));
}
export function clearJournalDrafts(): void {
  drafts.clear();
}
const noopSubscribe = () => () => {};
const emptySnapshot = { entry: null, dirty: false, saving: false, error: "" };
export function useJournal(scope: string, day: string, ready: boolean) {
  const [loaded, setLoaded] = useState<{
      key: string;
      controller: JournalDraft;
    } | null>(null),
    [loadError, setLoadError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const controller =
    loaded?.key === `${scope}:${day}` && ready ? loaded.controller : null;
  useEffect(() => {
    let active = true;
    setLoaded(null);
    setLoadError("");
    if (!ready) return;
    const key = `${scope}:${day}`;
    const load = async () => {
      try {
        const entry = await getJournal(scope, day);
        let draft = drafts.get(key);
        if (!draft) {
          draft = new JournalDraft(entry, (value) => saveJournal(scope, value));
          drafts.set(key, draft);
        } else draft.replace(entry);
        if (active) setLoaded({ key, controller: draft });
      } catch {
        if (active)
          setLoadError("Could not load this log. Retry before editing.");
      }
    };
    void load();
    const unsubscribe = subscribeJournal(() => {
      void load();
    });
    return () => {
      active = false;
      unsubscribe();
      const draft = drafts.get(key);
      if (draft) void draft.flush().catch(() => {});
    };
  }, [scope, day, ready, attempt]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" && controller)
        void controller.flush().catch(() => {});
    });
    return () => subscription.remove();
  }, [controller]);
  const snapshot = useSyncExternalStore<
    ReturnType<JournalDraft["getSnapshot"]> | typeof emptySnapshot
  >(
    controller?.subscribe ?? noopSubscribe,
    controller?.getSnapshot ?? (() => emptySnapshot),
    () => emptySnapshot,
  );
  return {
    controller,
    ...snapshot,
    loadError,
    retry: () => setAttempt((value) => value + 1),
    loading: !controller && !loadError,
  };
}
