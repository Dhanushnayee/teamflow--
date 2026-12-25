import FoundationLayout from '../layouts/FoundationLayout.jsx';
import HealthCheckPanel from '../components/HealthCheckPanel.jsx';
import ProjectExplorer from '../components/ProjectExplorer.jsx';
import SetupCommands from '../components/SetupCommands.jsx';
import { useHealthCheck } from '../hooks/useHealthCheck.js';
import { PHASE_METADATA, STACK_SUMMARY } from '../utils/projectData.js';

export default function FoundationPage() {
  const health = useHealthCheck();
  const isChecking = health.state === 'loading' || health.state === 'idle';

  return (
    <FoundationLayout onRunCheck={health.runCheck} isChecking={isChecking}>
      <div className="space-y-9">
        <section id="overview" className="scroll-mt-24">
          <p className="text-sm font-medium text-blue-600">{PHASE_METADATA.phaseLabel}</p>
          <h1 className="mt-1.5 max-w-2xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
            TeamFlow foundation is ready for Phase 2
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
            The modular React JavaScript frontend, Django REST Framework backend structure,
            environment-based MySQL configuration, and live health-check API are in place.
            Dashboard, permanent sidebar, and authentication are intentionally deferred.
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
            {STACK_SUMMARY.map((item) => (
              <div key={item.layer}>
                <dt className="text-xs font-semibold text-slate-900">{item.layer}</dt>
                <dd className="mt-1 text-sm text-slate-600 leading-relaxed">{item.details}</dd>
              </div>
            ))}
          </dl>
        </section>

        <HealthCheckPanel health={health} />
        <ProjectExplorer />
        <SetupCommands />
      </div>
    </FoundationLayout>
  );
}
