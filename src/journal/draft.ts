import { Journal } from "./types";
type Snapshot = {
  entry: Journal;
  dirty: boolean;
  saving: boolean;
  error: string;
};
export class JournalDraft {
  private snapshot: Snapshot;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private version = 0;
  constructor(
    entry: Journal,
    private persist: (entry: Journal) => Promise<Journal>,
  ) {
    this.snapshot = { entry, dirty: false, saving: false, error: "" };
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(patch: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  change(patch: Partial<Pick<Journal, "text" | "photos">>) {
    this.version++;
    this.publish({
      entry: { ...this.snapshot.entry, ...patch },
      dirty: true,
      error: "",
    });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.flush().catch(() => {});
    }, 350);
  }
  replace(entry: Journal) {
    if (
      !this.snapshot.dirty &&
      !this.running &&
      (entry.revision !== this.snapshot.entry.revision ||
        entry.synced !== this.snapshot.entry.synced)
    )
      this.publish({ entry });
  }
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.running) {
      await this.running;
      if (this.snapshot.dirty) return this.flush();
      return;
    }
    if (!this.snapshot.dirty) return;
    const entry = this.snapshot.entry,
      version = this.version;
    this.publish({ saving: true, error: "" });
    this.running = (async () => {
      try {
        const saved = await this.persist(entry);
        this.publish({
          entry:
            version === this.version
              ? saved
              : {
                  ...this.snapshot.entry,
                  revision: saved.revision,
                  updatedAt: saved.updatedAt,
                },
          dirty: version !== this.version,
        });
      } catch (error) {
        this.publish({
          error: "Could not save on this device. Keep the app open and retry.",
        });
        throw error;
      } finally {
        this.running = null;
        this.publish({ saving: false });
      }
    })();
    await this.running;
    if (this.snapshot.dirty) return this.flush();
  }
}
