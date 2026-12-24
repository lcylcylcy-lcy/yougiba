/**
 * Frame-time statistics + resolution cap (Batch 20).
 * Pure logic, unit-tested in scripts/test-perf.ts.
 */

/** Rolling frame-time window: fps, avg/p95 frame ms, worst frame. */
export class FrameStats {
  private samples: number[] = [];
  private head = 0;
  private filled = 0;
  constructor(private capacity = 120) {
    this.samples = new Array(capacity).fill(0);
  }

  push(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return;
    this.samples[this.head] = frameMs;
    this.head = (this.head + 1) % this.capacity;
    if (this.filled < this.capacity) this.filled++;
  }

  get count(): number {
    return this.filled;
  }

  summary(): { fps: number; avgMs: number; p95Ms: number; worstMs: number } {
    if (this.filled === 0) return { fps: 0, avgMs: 0, p95Ms: 0, worstMs: 0 };
    const arr = this.samples.slice(0, this.filled).sort((a, b) => a - b);
    const sum = arr.reduce((s, v) => s + v, 0);
    const avgMs = sum / arr.length;
    const p95Ms = arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.95))];
    return { fps: avgMs > 0 ? 1000 / avgMs : 0, avgMs, p95Ms, worstMs: arr[arr.length - 1] };
  }
}

/**
 * Cap the WebGL backing-store pixel count without touching visual quality
 * settings (antialias/shadows/effects stay as-is). Phones in landscape are
 * far below the cap and keep full devicePixelRatio (up to 2); only huge
 * desktop windows (e.g. 4K at DPR 2 = 33M px) are scaled to the cap, which
 * is still above 1440p native.
 */
export const MAX_BACKING_PIXELS = 3_600_000;

export function cappedPixelRatio(cssW: number, cssH: number, devicePixelRatio: number): number {
  const dpr = Math.min(Math.max(devicePixelRatio || 1, 1), 2);
  const cssPixels = Math.max(1, cssW) * Math.max(1, cssH);
  const byBudget = Math.sqrt(MAX_BACKING_PIXELS / cssPixels);
  return Math.max(1, Math.min(dpr, byBudget));
}
