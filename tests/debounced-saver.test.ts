import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDebouncedSaver } from '../src/renderer/src/lib/debounced-saver'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('createDebouncedSaver', () => {
  it('keeps text pending when save fails and retries on next flush', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('disk')).mockResolvedValue(undefined)
    const onError = vi.fn()
    const saver = createDebouncedSaver(save, 800, onError)
    saver.schedule('keep me')
    await expect(saver.flush()).rejects.toThrow('disk')
    expect(onError).toHaveBeenCalled()
    await saver.flush()
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith('keep me')
  })

  it('timer save failure is handled and retried later', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('disk')).mockResolvedValue(undefined)
    const saver = createDebouncedSaver(save, 800)
    saver.schedule('x')
    await vi.advanceTimersByTimeAsync(800)
    await saver.flush()
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('does not start a second save while one is in flight', async () => {
    let release: () => void = () => {}
    const save = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)))
      .mockResolvedValue(undefined)
    const saver = createDebouncedSaver(save, 800)
    saver.schedule('one')
    const first = saver.flush()
    saver.schedule('two')
    const second = saver.flush()
    await Promise.resolve()
    expect(save).toHaveBeenCalledTimes(1)
    release()
    await Promise.all([first, second])
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith('two')
  })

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
