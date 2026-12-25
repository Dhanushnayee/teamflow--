import { useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import AgendaItem from './AgendaItem.jsx';

export default function MeetingAgendaBuilder({
  items = [],
  totalDurationMinutes = 0,
  meetingDurationMinutes = 0,
  exceedsDuration = false,
  members = [],
  onAdd,
  onUpdate,
  onDelete,
  onReorder,
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [presenter, setPresenter] = useState('');
  const [duration, setDuration] = useState('15');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  async function handleAdd(e) {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Agenda item title is required.');
      return;
    }
    try {
      await onAdd?.({
        title: title.trim(),
        description: description.trim(),
        presenter: presenter ? Number(presenter) : null,
        duration_minutes: Math.max(1, Number(duration) || 10),
        notes: notes.trim(),
      });
      setTitle('');
      setDescription('');
      setPresenter('');
      setDuration('15');
      setNotes('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not add agenda item.');
    }
  }

  async function handleMove(index, delta) {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    await onReorder?.(items[index], items[targetIdx], index, targetIdx);
  }

  return (
    <div className="space-y-4">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
          exceedsDuration
            ? 'border-amber-300 bg-amber-50 text-amber-800'
            : 'border-slate-200 bg-white text-slate-700'
        }`}
      >
        <div className="flex items-center gap-2">
          {exceedsDuration && <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />}
          <span>
            Planned agenda duration:{' '}
            <strong className="tabular-nums">{totalDurationMinutes} min</strong>
            {meetingDurationMinutes > 0 && (
              <> / Scheduled meeting: <strong className="tabular-nums">{meetingDurationMinutes} min</strong></>
            )}
          </span>
        </div>
        {exceedsDuration && (
          <span className="font-semibold">
            Warning: agenda exceeds meeting duration by {totalDurationMinutes - meetingDurationMinutes} min
          </span>
        )}
      </div>

      <form onSubmit={handleAdd} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Add Agenda Item</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px_110px]">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Agenda item title..."
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
          <select
            value={presenter}
            onChange={(e) => setPresenter(e.target.value)}
            aria-label="Agenda presenter"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="">Presenter (optional)</option>
            {members.map((m) => (
              <option key={m.id} value={String(m.id)}>{m.full_name}</option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            max="480"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            aria-label="Duration in minutes"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 tabular-nums"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description..."
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Preparation notes..."
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
        </div>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Item
          </button>
        </div>
      </form>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-xs text-slate-500">
          No agenda items added yet.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item, idx) => (
            <AgendaItem
              key={item.id}
              item={item}
              index={idx}
              total={items.length}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onMove={handleMove}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
