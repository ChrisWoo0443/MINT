/**
 * Mic constraints for recording. Chromium's echoCancellation 'all' removes everything the Mac
 * plays (the meeting app included) from the mic, so speaker playback isn't transcribed as the
 * user too. It's an ideal, not exact, constraint: a mic that can't do it still opens.
 */
export function micConstraints(deviceId: string): MediaStreamConstraints {
  // 'all' is newer than the DOM types, which only know booleans.
  const echoCancellation = 'all' as unknown as boolean
  return {
    audio:
      deviceId && deviceId !== 'default'
        ? { deviceId: { exact: deviceId }, echoCancellation }
        : { echoCancellation }
  }
}
