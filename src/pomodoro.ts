/** Format seconds as MM:SS, adding HH: only when a non-zero hour remains. */
export function formatPomodoroTime(totalSeconds: number): string {
  const safeSeconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? String(hours).padStart(2, '0') + ':' + mm + ':' + ss : mm + ':' + ss;
}
export function getPomodoroDurationSeconds(hours: number, minutes: number, seconds: number): number {
  if (![hours, minutes, seconds].every(Number.isFinite)) return 0;
  const h = Math.min(99, Math.max(0, Math.floor(hours)));
  const m = Math.min(59, Math.max(0, Math.floor(minutes)));
  const s = Math.min(59, Math.max(0, Math.floor(seconds)));
  return h * 3600 + m * 60 + s;
}
export function getPomodoroProgress(durationMs: number, remainingMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0 || !Number.isFinite(remainingMs)) return 0;
  return Math.min(100, Math.max(0, ((durationMs - Math.max(0, remainingMs)) / durationMs) * 100));
}
export function getPomodoroMilestoneCues(previousRemainingMs: number, remainingMs: number, durationMs: number): number[] {
  if (![previousRemainingMs, remainingMs, durationMs].every(Number.isFinite) || durationMs <= 0) return [];
  return [300, 60, 30].filter((seconds) => {
    const thresholdMs = seconds * 1000;
    return durationMs >= thresholdMs && previousRemainingMs >= thresholdMs && remainingMs < thresholdMs;
  });
}
export function getPomodoroCountdownSecond(remainingMs: number): number | null {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return null;
  const seconds = Math.ceil(remainingMs / 1000);
  return seconds >= 1 && seconds <= 10 ? seconds : null;
}