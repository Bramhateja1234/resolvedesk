const STATUS_SEGMENTS = [
  { key: 'openCount', label: 'Open', className: 'workload-segment--open' },
  { key: 'inProgressCount', label: 'In progress', className: 'workload-segment--progress' },
  { key: 'resolvedCount', label: 'Resolved', className: 'workload-segment--resolved' },
  { key: 'closedCount', label: 'Closed', className: 'workload-segment--closed' },
]

export function WorkloadDistribution({ agents }) {
  return (
    <section className="workload-chart" aria-label="Ticket workload by agent">
      <div className="workload-chart-header">
        <h3>Ticket distribution</h3>
        <div className="workload-chart-legend" aria-label="Ticket status legend">
          {STATUS_SEGMENTS.map((segment) => (
            <span key={segment.key}>
              <i className={`workload-legend-swatch ${segment.className}`} aria-hidden="true" />
              {segment.label}
            </span>
          ))}
        </div>
      </div>
      <ul className="workload-chart-list">
        {agents.map((agent) => {
          const total = STATUS_SEGMENTS.reduce(
            (sum, segment) => sum + (Number(agent[segment.key]) || 0),
            0
          )

          return (
            <li className="workload-chart-row" key={agent.agentId}>
              <div className="workload-chart-row-label">
                <strong>{agent.agentName}</strong>
                <span>{agent.assignedCount} assigned</span>
              </div>
              <div
                className="workload-chart-track"
                role="img"
                aria-label={`${agent.agentName}: ${STATUS_SEGMENTS.map(
                  (segment) => `${Number(agent[segment.key]) || 0} ${segment.label.toLowerCase()}`
                ).join(', ')}`}
              >
                {STATUS_SEGMENTS.map((segment) => {
                  const count = Number(agent[segment.key]) || 0
                  const width = total > 0 ? (count / total) * 100 : 0
                  return (
                    <span
                      key={segment.key}
                      className={`workload-chart-segment ${segment.className}`}
                      style={{ width: `${width}%` }}
                    />
                  )
                })}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
