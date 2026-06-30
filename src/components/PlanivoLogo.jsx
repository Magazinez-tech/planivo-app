export default function PlanivoLogo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="p-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3987E5" />
          <stop offset="55%" stopColor="#4FB8A6" />
          <stop offset="100%" stopColor="#7F77DD" />
        </linearGradient>
      </defs>
      <path
        d="M28 12 C28 9 30 7 33 7 L58 7 C72 7 82 17 82 31 C82 45 72 53 58 53 L38 53 L38 88 C38 91 36 93 33 93 C30 93 28 91 28 88 Z"
        fill="url(#p-grad)"
      />
      <rect x="36" y="36" width="22" height="9" rx="3" fill="#5DCAA5" />
      <rect x="36" y="49" width="18" height="9" rx="3" fill="#378ADD" />
      <rect x="40" y="62" width="20" height="9" rx="3" fill="#7F77DD" />
      <path d="M28 53 L28 88 L42 70 Z" fill="#3987E5" opacity="0.9" />
    </svg>
  )
}
