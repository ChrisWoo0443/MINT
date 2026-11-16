// Shared by both pages: copy buttons and the docs contents highlight.
;(() => {
  // Lets the stylesheet show controls that only work with JavaScript.
  document.documentElement.classList.add('js')

  document.querySelectorAll('.copy[data-copy]').forEach((copyButton) => {
    const originalLabel = copyButton.textContent
    let resetTimer = 0
    copyButton.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copyButton.dataset.copy)
        copyButton.textContent = 'Copied'
      } catch {
        copyButton.textContent = 'Press ⌘C to copy'
      }
      clearTimeout(resetTimer)
      resetTimer = setTimeout(() => {
        copyButton.textContent = originalLabel
      }, 1600)
    })
  })

  const contentsLinks = document.querySelectorAll('.docs-sidebar a[href^="#"]')
  const docsSections = document.querySelectorAll('.docs-content section[id]')
  if (!contentsLinks.length || !docsSections.length) return

  const linksBySectionId = new Map()
  contentsLinks.forEach((contentsLink) => {
    linksBySectionId.set(contentsLink.getAttribute('href').slice(1), contentsLink)
  })
  const markCurrentSection = (sectionId) => {
    contentsLinks.forEach((contentsLink) => {
      const isCurrent = contentsLink === linksBySectionId.get(sectionId)
      contentsLink.classList.toggle('active', isCurrent)
      if (isCurrent) contentsLink.setAttribute('aria-current', 'location')
      else contentsLink.removeAttribute('aria-current')
    })
  }
  const sectionObserver = new IntersectionObserver(
    (observedEntries) => {
      observedEntries.forEach((observedEntry) => {
        if (observedEntry.isIntersecting) markCurrentSection(observedEntry.target.id)
      })
    },
    { rootMargin: '-30% 0px -60% 0px' }
  )
  docsSections.forEach((docsSection) => sectionObserver.observe(docsSection))
})()
