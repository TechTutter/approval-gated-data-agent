import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DashboardSpec } from '@/lib/types'
import { Dashboard } from './Dashboard'
import { DataTable } from './DataTable'

describe('DataTable', () => {
  it('renders headers and rows', () => {
    render(
      <DataTable
        w={{
          type: 'table',
          columns: ['name', 'qty'],
          rows: [
            ['lamp', 3],
            ['desk', null],
          ],
        }}
      />,
    )
    expect(screen.getByRole('columnheader', { name: 'qty' })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(3)
    expect(screen.getByText('lamp')).toBeInTheDocument()
  })
})

describe('Dashboard', () => {
  const spec: DashboardSpec = {
    title: 'Sales',
    sources: ['SELECT 1', 'SELECT 2'],
    widgets: [
      { type: 'kpi', label: 'Revenue', value: 1234, delta: 0.125, source: 1 },
      { type: 'table', columns: ['a'], rows: [[1]] },
    ],
  }

  it('shows the source SQL only behind the toggle, and only when source is set', () => {
    render(<Dashboard spec={spec} />)
    expect(screen.getByText('+12.5%')).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.queryByText('SELECT 2')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /based on/ }))
    expect(screen.getByText('SELECT 2')).toBeInTheDocument()
  })

  it('shows "No data" instead of an empty chart', () => {
    render(
      <Dashboard
        spec={{
          title: 'Empty',
          sources: [],
          widgets: [{ type: 'bar', title: 'By month', x: 'm', y: 'r', data: [] }],
        }}
      />,
    )
    expect(screen.getByText('No data')).toBeInTheDocument()
    expect(screen.queryByText('NaN')).not.toBeInTheDocument()
  })
})
