// The open-notebook mark from the app icon, drawn in the current text color.
export function BrandMark({ size = 28 }: { size?: number }): React.JSX.Element {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 9.5a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H18.4a2.4 2.4 0 0 1-4.8 0H5a2 2 0 0 1-2-2z"
        fill="currentColor"
        opacity="0.35"
      />
      <path d="M5 6.6 15.3 8.4V25L5 23.2z" fill="currentColor" />
      <path d="M27 6.6 16.7 8.4V25L27 23.2z" fill="currentColor" />
    </svg>
  )
}
