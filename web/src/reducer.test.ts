import { describe, expect, it } from 'vitest'
import type { Approval } from './types'
import { initialState, reducer, toMsgs, type Action } from './reducer'

const run = (actions: Action[]) => actions.reduce(reducer, initialState)

describe('reducer', () => {
  it('appends tokens to one assistant bubble', () => {
    const s = run([
      { type: 'send', text: 'hi' },
      { type: 'token', text: 'Hel' },
      { type: 'token', text: 'lo' },
    ])
    expect(s.messages).toEqual([
      { role: 'user', text: 'hi' },
      { role: 'assistant', text: 'Hello' },
    ])
    expect(s.running).toBe(true)
  })

  it('starts a new bubble after a tool call', () => {
    const s = run([
      { type: 'token', text: 'Checking' },
      { type: 'tool_call', id: 't1', tool: 'run_query', args: {} },
      { type: 'token', text: 'Done' },
    ])
    expect(s.messages.map((m) => m.text)).toEqual(['Checking', 'Done'])
  })

  it('matches tool_result to its tool_call', () => {
    const s = run([
      { type: 'tool_call', id: 't1', tool: 'run_query', args: { sql: 'SELECT 1' } },
      { type: 'tool_call', id: 't2', tool: 'list_tables', args: {} },
      { type: 'tool_result', id: 't1', result: '[]', is_error: false, duration_ms: 12 },
    ])
    expect(s.timeline[0]).toMatchObject({ id: 't1', result: '[]', isError: false, durationMs: 12 })
    expect(s.timeline[1].result).toBeUndefined()
  })

  it('collects dashboards', () => {
    const spec = { title: 'T', widgets: [], sources: [] }
    expect(run([{ type: 'dashboard', spec }]).dashboards).toEqual([spec])
  })

  it('keeps the approval and stops running when approval_required arrives', () => {
    const approval = { id: 'a1', status: 'pending' } as Approval
    const s = run([
      { type: 'send', text: 'q' },
      { type: 'approval_required', approval },
    ])
    expect(s.approvals).toEqual([approval])
    expect(s.running).toBe(false)
  })

  it('stops running on done and keeps errors', () => {
    const s = run([
      { type: 'send', text: 'q' },
      { type: 'error', message: 'boom' },
      { type: 'done' },
    ])
    expect(s).toMatchObject({ running: false, error: 'boom' })
  })
})

describe('toMsgs', () => {
  it('keeps text blocks and drops tool-only messages', () => {
    expect(
      toMsgs([
        { role: 'user', content: 'q' },
        {
          role: 'assistant',
          content: [{ type: 'text', text: 'a' }, { type: 'tool_use' }, { type: 'text', text: 'b' }],
        },
        { role: 'user', content: [{ type: 'tool_result' }] },
      ]),
    ).toEqual([
      { role: 'user', text: 'q' },
      { role: 'assistant', text: 'ab' },
    ])
  })
})
