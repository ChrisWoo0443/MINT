import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDebouncedSaver } from '../src/renderer/src/lib/debounced-saver'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('createDebouncedSaver', () => {
  it('saves once after delay with latest text', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const saver = createDebouncedSaver(save, 800)
    saver.schedule('a')
    saver.schedule('ab')
    await vi.advanceTimersByTimeAsync(799)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('ab')
  })

  it('flush saves pending text immediately', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const saver = createDebouncedSaver(save, 800)
    saver.schedule('draft')
    await saver.flush()
    expect(save).toHaveBeenCalledWith('draft')
    await vi.advanceTimersByTimeAsync(2000)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('flush with nothing pending does not save', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    await createDebouncedSaver(save, 800).flush()
    expect(save).not.toHaveBeenCalled()
  })
})
