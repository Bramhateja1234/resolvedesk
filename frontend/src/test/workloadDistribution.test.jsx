import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WorkloadDistribution } from '../components/WorkloadDistribution'

describe('WorkloadDistribution', () => {
  it('visualizes real ticket status counts with normalized segments', () => {
    render(
      <WorkloadDistribution
        agents={[
          {
            agentId: 7,
            agentName: 'Jordan Lee',
            assignedCount: 6,
            openCount: 3,
            inProgressCount: 1,
            resolvedCount: 2,
            closedCount: 0,
          },
        ]}
      />
    )

    expect(screen.getByRole('img', {
      name: 'Jordan Lee: 3 open, 1 in progress, 2 resolved, 0 closed',
    })).toBeInTheDocument()

    const row = screen.getByRole('listitem')
    const segments = within(row).getAllByRole('img')[0].querySelectorAll('span')
    const widths = Array.from(segments, (segment) => Number.parseFloat(segment.style.width))
    expect(widths[0]).toBe(50)
    expect(widths[1]).toBeCloseTo(16.67, 1)
    expect(widths[2]).toBeCloseTo(33.33, 1)
    expect(widths[3]).toBe(0)
    expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(100, 5)
  })

  it('renders empty status segments without dividing by zero', () => {
    render(
      <WorkloadDistribution
        agents={[
          {
            agentId: 8,
            agentName: 'Avery Chen',
            assignedCount: 0,
            openCount: 0,
            inProgressCount: 0,
            resolvedCount: 0,
            closedCount: 0,
          },
        ]}
      />
    )

    expect(screen.getByRole('img', {
      name: 'Avery Chen: 0 open, 0 in progress, 0 resolved, 0 closed',
    })).toBeInTheDocument()
    const segments = screen.getByRole('img').querySelectorAll('span')
    expect(segments).toHaveLength(4)
    expect(Array.from(segments, (segment) => segment.style.width)).toEqual([
      '0%',
      '0%',
      '0%',
      '0%',
    ])
  })
})
