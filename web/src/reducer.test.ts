import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Approval } from './types'
import { chunkRate, initialState, reducer, statusLabel, toMsgs, type Action } from './reducer'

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

  it('places dashboards after the messages that came before them', () => {
    const spec = { title: 'T', widgets: [], sources: [] }
    const s = run([
      { type: 'send', text: 'q' },
      { type: 'dashboard', spec },
    ])
    expect(s.dashboards).toEqual([{ spec, at: 1 }])
  })

  it('closes the proposal row in the timeline when the human decides', () => {
    const s = run([
      { type: 'tool_call', id: 't1', tool: 'propose_price_update', args: {} },
      { type: 'decided', tool: 'propose_price_update', outcome: 'rejected' },
    ])
    expect(s.timeline[0].result).toBe('rejected')
  })

  it('keeps the approval and stops running when approval_required arrives', () => {
    const approval = { id: 'a1', status: 'pending' } as Approval
    const s = run([
      { type: 'send', text: 'q' },
      { type: 'approval_required', approval },
    ])
    expect(s.approvals).toEqual([{ approval, at: 1 }])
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

describe('thinking', () => {
  afterEach(() => vi.useRealTimers())

  it('accumulates chunks into one live block', () => {
    const s = run([
      { type: 'thinking', text: 'Let me ' },
      { type: 'thinking', text: 'see' },
    ])
    expect(s.messages).toMatchObject([{ role: 'thinking', text: 'Let me see' }])
    expect(s.messages[0].thoughtMs).toBeUndefined()
  })

  it('collapses with its duration when a token or tool call arrives', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    let s = run([{ type: 'thinking', text: 'a' }])
    vi.setSystemTime(8400)
    s = reducer(s, { type: 'token', text: 'Hi' })
    expect(s.messages).toMatchObject([
      { role: 'thinking', text: 'a', thoughtMs: 7400 },
      { role: 'assistant', text: 'Hi' },
    ])
    s = run([
      { type: 'thinking', text: 'b' },
      { type: 'tool_call', id: 't', tool: 'run_query', args: {} },
      { type: 'thinking', text: 'c' },
    ])
    expect(s.messages.map((m) => [m.text, m.thoughtMs !== undefined])).toEqual([
      ['b', true],
      ['c', false],
    ])
  })
})

describe('statusLabel', () => {
  const at = (...a: Action[]) => statusLabel(run([{ type: 'send', text: 'q' }, ...a]))

  it('follows the last event', () => {
    expect(at()).toBe('Thinking…')
    expect(at({ type: 'thinking', text: 'x' })).toBe('Thinking…')
    expect(at({ type: 'tool_call', id: 't', tool: 'run_query', args: {} })).toBe(
      'Running run_query…',
    )
    expect(at({ type: 'token', text: 'x' })).toBe('Writing answer…')
    const approval = { id: 'a1', status: 'pending' } as Approval
    expect(at({ type: 'approval_required', approval })).toBe('Waiting for your approval')
  })

  it('is null when idle', () => {
    expect(statusLabel(initialState)).toBeNull()
    expect(at({ type: 'done' })).toBeNull()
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

describe('usage and rate', () => {
  afterEach(() => vi.useRealTimers())

  it('accumulates usage across turns and attaches it to the assistant turn', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    let s = run([
      { type: 'send', text: 'hi' },
      { type: 'token', text: 'a' },
    ])
    vi.setSystemTime(4000)
    s = reducer(s, { type: 'done', usage: { input_tokens: 100, output_tokens: 20 } })
    expect(s.messages[1].usage).toEqual({ input_tokens: 100, output_tokens: 20, ms: 3000 })
    s = reducer(s, { type: 'resume' })
    s = reducer(s, { type: 'done', usage: { input_tokens: 50, output_tokens: 5 } })
    expect(s.totals).toEqual({ input_tokens: 150, output_tokens: 25 })
    expect(reducer(s, { type: 'done' }).totals).toEqual(s.totals)
  })

  it('computes chunks per second over the window', () => {
    expect(chunkRate([], 10000)).toBe(0)
    expect(chunkRate([4000, 6000, 7000, 9000, 10000], 10000)).toBe(0.8)
    expect(chunkRate([1000, 2000, 9500], 10000)).toBe(0.2)
  })
})
