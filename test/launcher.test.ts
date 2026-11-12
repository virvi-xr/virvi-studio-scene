import { describe, it, expect } from 'vitest'
import { dotAlpha, faceUvs, launcherStatus } from '../src/studio/launcher'

describe('launcher', () => {
  it('says when Virvi is working, and pulses for it', () => {
    expect(launcherStatus({ stage: 'building', phase: 'model', progress: [] })).toEqual({ label: 'Building…', tone: 'working' })
    expect(launcherStatus({ stage: 'thinking' }).tone).toBe('working')
    const alphas = [0, 250, 500, 750].map((t) => dotAlpha('working', t))
    expect(Math.max(...alphas) - Math.min(...alphas)).toBeGreaterThan(0.5)
  })
  it('flags what needs the visitor, and holds still when idle', () => {
    expect(launcherStatus({ stage: 'needs_input' }).tone).toBe('attention')
    expect(launcherStatus({ stage: 'ready' }).tone).toBe('ready')
    expect(launcherStatus({ stage: 'failed', retry: 'resend' }).tone).toBe('trouble')
    expect(launcherStatus({ stage: 'no_design' }).tone).toBe('idle')
    expect(dotAlpha('idle', 123)).toBe(1)
  })
  it('crops one cell of the 4 x 3 face atlas', () => {
    const near = (got: number[], want: number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 9))
    near(faceUvs('happy'), [0, 2 / 3, 0, 1, 0.25, 1, 0.25, 2 / 3])
    near(faceUvs('sleepy'), [0.75, 0, 0.75, 1 / 3, 1, 1 / 3, 1, 0])
  })
})
