import { ApiError } from '../api';

export type Status = 'saved' | 'saving' | 'unsaved' | 'conflict';
const PAUSE_MS = 700;
const RETRY_MS = 5000;

/** Saves in the background, one request at a time, always with the version the last answer brought. */
export class Saver<C> {
  private stored: C;
  /** Sent, but without an answer: it may have arrived. Sent again just like that, the server recognises it. */
  private unsure: C | null = null;
  private stuck = false;
  private closed = false;
  private running: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    public content: C,
    private version: number,
    private readonly put: (content: C, version: number) => Promise<number>,
    private readonly tell: (status: Status, version: number) => void,
  ) {
    this.stored = content;
  }

  /** Whether leaving now would lose something that could still be saved. */
  get dirty() {
    return this.content !== this.stored && !this.stuck;
  }

  change(content: C) {
    this.content = content;
    this.later(PAUSE_MS);
  }

  /** True when everything is on the server. */
  readonly flush = (): Promise<boolean> => {
    clearTimeout(this.timer);
    // Cleared in a later step even if there was nothing to save; otherwise the finished promise would block every save after it
    this.running ??= this.save().finally(() => { this.running = null; });
    return this.running;
  };

  /** One last try, without repeating it. */
  close() {
    this.closed = true;
    clearTimeout(this.timer);
    if (this.dirty) void this.flush();
  }

  private later(ms: number) {
    clearTimeout(this.timer);
    if (!this.closed) this.timer = setTimeout(this.flush, ms);
  }

  private async save() {
    try {
      while (this.content !== this.stored) {
        if (this.stuck) return false;
        const sent = this.unsure ?? this.content;
        this.unsure = sent;
        this.tell('saving', this.version);
        this.version = await this.put(sent, this.version);
        this.unsure = null;
        this.stored = sent;
      }
      this.tell('saved', this.version);
      return true;
    } catch (e) {
      const refused = e instanceof ApiError && e.status < 500;
      if (refused) this.unsure = null;
      this.stuck = e instanceof ApiError && e.status === 409;
      this.tell(this.stuck ? 'conflict' : 'unsaved', this.version);
      // Try again by itself: the connection may just have dropped. What the server refuses stays refused until it changes
      if (!refused) this.later(RETRY_MS);
      return false;
    }
  }
}
