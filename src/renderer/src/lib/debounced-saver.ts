export interface DebouncedSaver {
  schedule(text: string): void
  flush(): Promise<void>
}

export function createDebouncedSaver(
  save: (text: string) => Promise<void>,
  delayMs: number
): DebouncedSaver {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pendingText: string | null = null

  const flush = async (): Promise<void> => {
    if (timer) clearTimeout(timer)
    timer = null
    if (pendingText === null) return
    const textToSave = pendingText
    pendingText = null
    await save(textToSave)
  }

  return {
    schedule(text) {
      pendingText = text
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => void flush(), delayMs)
    },
    flush
  }
}
