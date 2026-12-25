import { useEffect, useState } from 'react';
import { Clock, Pause, Play, Plus, Square } from 'lucide-react';
import {
  addTimeEntry,
  pauseTaskTimer,
  startTaskTimer,
  stopTaskTimer,
} from '../../services/taskAutomationService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  formatDurationMinutes,
  formatElapsedSeconds,
} from '../../utils/taskAutomationHelpers.js';

export default function TaskTimeTracker({
  taskId,
  activeTimer = null,
  totalMinutes = 0,
  estimatedHours = null,
  actorId,
  onChange,
  onToast,
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [manualMinutes, setManualMinutes] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [showManual, setShowManual] = useState(false);

  useEffect(() => {
    if (!activeTimer) {
      setElapsedSeconds(0);
      return undefined;
    }

    const computeSeconds = () => {
      const base = Number(activeTimer.accumulated_minutes || 0) * 60;
      if (activeTimer.is_paused) return base;
      const startedMs = new Date(activeTimer.started_at).getTime();
      const delta = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
      return base + delta;
    };

    setElapsedSeconds(computeSeconds());
    if (activeTimer.is_paused) return undefined;

    const timer = window.setInterval(() => {
      setElapsedSeconds(computeSeconds());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeTimer]);

  async function handleStart() {
    setBusy(true);
    try {
      await startTaskTimer(taskId, {}, actorId);
      onToast?.(activeTimer?.is_paused ? 'Timer resumed.' : 'Timer started.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Could not start timer.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handlePause() {
    setBusy(true);
    try {
      await pauseTaskTimer(taskId, actorId);
      onToast?.('Timer paused.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Could not pause timer.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleStop() {
    setBusy(true);
    try {
      const stopped = await stopTaskTimer(taskId, actorId);
      onToast?.(`Logged ${formatDurationMinutes(stopped.duration_minutes)}.`);
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Could not stop timer.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    const mins = Number(manualMinutes);
    if (!Number.isFinite(mins) || mins <= 0) {
      onToast?.('Enter a positive number of minutes.', 'error');
      return;
    }
    setBusy(true);
    try {
      await addTimeEntry(
        taskId,
        { duration_minutes: Math.round(mins), note: manualNote.trim() },
        actorId
      );
      setManualMinutes('');
      setManualNote('');
      setShowManual(false);
      onToast?.(`Logged ${formatDurationMinutes(mins)}.`);
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to log time.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  const estMinutes =
    estimatedHours !== null && estimatedHours !== undefined && Number(estimatedHours) > 0
      ? Math.round(Number(estimatedHours) * 60)
      : null;
  const pct = estMinutes ? Math.min(100, Math.round((totalMinutes / estMinutes) * 100)) : 0;
  const overEstimate = estMinutes ? totalMinutes > estMinutes : false;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span className="font-semibold text-slate-900 tabular-nums">
            {formatDurationMinutes(totalMinutes)}
          </span>
          <span>logged</span>
          {estMinutes !== null && (
            <span className={overEstimate ? 'text-rose-600 font-medium tabular-nums' : 'text-slate-400 tabular-nums'}>
              / {formatDurationMinutes(estMinutes)} est.
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowManual((prev) => !prev)}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Log manually
        </button>
      </div>

      {estMinutes !== null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              overEstimate ? 'bg-rose-500' : 'bg-blue-600'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
        <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
          {formatElapsedSeconds(elapsedSeconds)}
          {activeTimer?.is_paused && (
            <span className="ml-2 font-sans text-[11px] font-medium text-amber-600">
              Paused
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!activeTimer || activeTimer.is_paused ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleStart}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              {activeTimer?.is_paused ? 'Resume' : 'Start'}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handlePause}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Pause
            </button>
          )}

          {activeTimer && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStop}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop
            </button>
          )}
        </div>
      </div>

      {showManual && (
        <form onSubmit={handleManualSubmit} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[110px_1fr]">
            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                Minutes
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                placeholder="45"
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                Note (optional)
              </label>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="e.g., Reviewed PR feedback and updated tests"
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              Save Entry
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
