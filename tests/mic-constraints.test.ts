import { describe, expect, it } from 'vitest'
import { micConstraints } from '../src/shared/mic-constraints'

describe('micConstraints', () => {
  it('asks the mic to cancel everything the Mac plays, so meeting audio is not transcribed twice', () => {
    expect(micConstraints('default')).toEqual({ audio: { echoCancellation: 'all' } })
    expect(micConstraints('')).toEqual({ audio: { echoCancellation: 'all' } })
  })

  it('keeps the chosen mic', () => {
    expect(micConstraints('usb-mic')).toEqual({
      audio: { deviceId: { exact: 'usb-mic' }, echoCancellation: 'all' }
    })
  })
})
