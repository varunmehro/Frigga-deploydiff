export function DeployDiffLogo({ className = 'h-7 w-7' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#090D14" />
      <rect x="1" y="1" width="62" height="62" rx="13" stroke="#1E293B" strokeWidth="2" />
      <path
        d="M19 20H43"
        stroke="#E2E8F0"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M38.5 15.5L44 20L38.5 24.5"
        stroke="#E2E8F0"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17" cy="32" r="7.5" fill="#60A5FA" />
      <circle cx="47" cy="32" r="7.5" fill="#F87171" />
      <path
        d="M45 41C41 49 23 49 19 41"
        stroke="#E2E8F0"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M17.5 45.5L18.5 40L24 41.5"
        stroke="#E2E8F0"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
