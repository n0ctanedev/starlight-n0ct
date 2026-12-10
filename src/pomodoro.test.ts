import { describe, expect, it } from 'vitest';
import {
  formatPomodoroTime,
  getPomodoroCountdownSecond,
  getPomodoroDurationSeconds,
  getPomodoroMilestoneCues,
  getPomodoroProgress,
} from './pomodoro.js';

describe('Pomodoro timer helpers', () => {
  it('keeps minutes and seconds padded when no hour field is needed', () => {
    expect(formatPomodoroTime(0)).toBe('00:00');
    expect(formatPomodoroTime(1)).toBe('00:01');
    expect(formatPomodoroTime(35)).toBe('00:35');
    expect(formatPomodoroTime(5 * 60 + 8)).toBe('05:08');
  });
  it('shows hours only when at least one hour remains', () => {
    expect(formatPomodoroTime(3600)).toBe('01:00:00');
    expect(formatPomodoroTime(3605)).toBe('01:00:05');
    expect(formatPomodoroTime(2 * 3600 + 7 * 60 + 9)).toBe('02:07:09');
  });
  it('normalizes duration fields and rejects non-finite values', () => {
    expect(getPomodoroDurationSeconds(1, 5, 9)).toBe(3909);
    expect(getPomodoroDurationSeconds(120, 90, 90)).toBe(99 * 3600 + 59 * 60 + 59);
    expect(getPomodoroDurationSeconds(Number.NaN, 1, 1)).toBe(0);
  });
  it('clamps elapsed progress to the timer duration', () => {
    expect(getPomodoroProgress(1000, 1000)).toBe(0);
    expect(getPomodoroProgress(1000, 500)).toBe(50);
    expect(getPomodoroProgress(1000, -10)).toBe(100);
    expect(getPomodoroProgress(0, 0)).toBe(0);
  });
  it('emits milestone cues once when the timer crosses each warning threshold', () => {
    expect(getPomodoroMilestoneCues(301000, 299000, 900000)).toEqual([300]);
    expect(getPomodoroMilestoneCues(61000, 59000, 900000)).toEqual([60]);
    expect(getPomodoroMilestoneCues(31000, 29000, 900000)).toEqual([30]);
    expect(getPomodoroMilestoneCues(300000, 299000, 300000)).toEqual([300]);
    expect(getPomodoroMilestoneCues(299000, 298000, 900000)).toEqual([]);
    expect(getPomodoroMilestoneCues(31000, 29000, 20000)).toEqual([]);
  });
  it('returns each second from 10 down to 1 for the final countdown', () => {
    expect(getPomodoroCountdownSecond(10000)).toBe(10);
    expect(getPomodoroCountdownSecond(1001)).toBe(2);
    expect(getPomodoroCountdownSecond(1000)).toBe(1);
    expect(getPomodoroCountdownSecond(0)).toBeNull();
    expect(getPomodoroCountdownSecond(11000)).toBeNull();
  });
});