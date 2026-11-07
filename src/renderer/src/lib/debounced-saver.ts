export interface DebouncedSaver {
  schedule(text: string): void
  flush(): Promise<void>
}

export function createDebouncedSaver(
  save: (text: string) => Promise<void>,
  delayMs: number,
  onError: (error: unknown) => void = () => {},
  onSuccess: () => void = () => {}
): DebouncedSaver {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pendingText: string | null = null
  let inFlight: Promise<void> | null = null

  // Saves are serialised: while one is running, callers wait, then the latest text is saved.
  // A failed save restores the text as pending so the next flush retries; flush rethrows.
  const flush = async (): Promise<void> => {
    if (timer) clearTimeout(timer)
    timer = null
    while (inFlight) await inFlight.catch(() => {})
    if (pendingText === null) return
    const textToSave = pendingText
    pendingText = null
    inFlight = save(textToSave)
    try {
      await inFlight
      onSuccess()
    } catch (error) {
      pendingText ??= textToSave
      onError(error)
      throw error
    } finally {
      inFlight = null
    }
  }

  return {
    schedule(text) {
      pendingText = text
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => void flush().catch(() => {}), delayMs)
    },
    flush
  }
}
