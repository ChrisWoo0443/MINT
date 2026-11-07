import { useId } from 'react'

// The open-notebook mark from the app icon, drawn inline so it scales crisply.
export function BrandMark({ size = 28 }: { size?: number }): React.JSX.Element {
  const gradientId = useId()
  const pagesId = useId()
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a63b8" />
          <stop offset="1" stopColor="#262a5c" />
        </linearGradient>
        <linearGradient id={pagesId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6c2a8" />
          <stop offset="1" stopColor="#b59cff" />
        </linearGradient>
      </defs>
      <path
        d="M3 9.5a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H18.4a2.4 2.4 0 0 1-4.8 0H5a2 2 0 0 1-2-2z"
        fill={`url(#${pagesId})`}
      />
      <path d="M5 6.6 15.3 8.4V25L5 23.2z" fill={`url(#${gradientId})`} />
      <path d="M27 6.6 16.7 8.4V25L27 23.2z" fill={`url(#${gradientId})`} />
    </svg>
  )
}
