export function CityScopeLogo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#0F766E" />
      <path
        d="M18 7.5C13.858 7.5 10.5 10.858 10.5 15C10.5 20.625 18 28.5 18 28.5C18 28.5 25.5 20.625 25.5 15C25.5 10.858 22.142 7.5 18 7.5Z"
        stroke="white"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="15" r="2.75" fill="white" />
      <path
        d="M9.5 26.5H26.5"
        stroke="white"
        strokeOpacity="0.45"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
