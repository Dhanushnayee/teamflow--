import { useEffect, useState } from 'react';
import { BellRing, Save } from 'lucide-react';
import { upsertTaskSLA } from '../../services/taskAutomationService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';

export default function TaskReminderSettings({
  taskId,
  sla = null,
  actorId,
  onChange,
  onToast,
}) {
  const [targetHours, setTargetHours] = useState(sla?.target_hours ?? 24);
  const [reminderBefore, setReminderBefore] = useState(sla?.reminder_hours_before ?? 4);
  const [escalationEnabled, setEscalationEnabled] = useState(
    sla?.escalation_enabled ?? true
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (sla?.configured) {
      setTargetHours(sla.target_hours);
      setReminderBefore(sla.reminder_hours_before);
      setEscalationEnabled(Boolean(sla.escalation_enabled));
    }
  }, [sla]);

  async function handleSave(e) {
    e.preventDefault();
    const hours = Number(targetHours);
    if (!Number.isFinite(hours) || hours <= 0) {
      onToast?.('SLA target must be greater than 0 hours.', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertTaskSLA(
        taskId,
        {
          target_hours: hours,
          reminder_hours_before: Math.max(0, Number(reminderBefore) || 0),
          escalation_enabled: escalationEnabled,
        },
        actorId
      );
      onToast?.('SLA and reminder settings saved.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to save SLA settings.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-3 border-t border-slate-100 pt-3">
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-medium text-slate-600">
            Target (wall-clock hrs)
          </label>
          <input
            type="number"
            min="1"
            step="1"
            value={targetHours}
            onChange={(e) => setTargetHours(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600">
            Remind before (hrs)
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={reminderBefore}
            onChange={(e) => setReminderBefore(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
        <input
          type="checkbox"
          checked={escalationEnabled}
          onChange={(e) => setEscalationEnabled(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        <BellRing className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        Notify project manager on breach
      </label>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
      >
        <Save className="h-3.5 w-3.5" aria-hidden="true" />
        {saving ? 'Saving...' : sla?.configured ? 'Update SLA Target' : 'Enable SLA Tracking'}
      </button>
    </form>
  );
}
