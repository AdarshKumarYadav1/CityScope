export function CityScopeLogo({
  className = 'h-8 w-8',
  variant = 'image',
}: {
  className?: string;
  variant?: 'image' | 'svg';
}) {
  if (variant === 'svg') {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <rect x="2" y="2" width="60" height="60" rx="16" fill="#340B5D" />
        <circle cx="33" cy="21" r="10.5" fill="#FFC324" />
        <path d="M18 22L24 18.5V39H18V22Z" fill="#00D5B2" />
        <path d="M24 18.5L31 22.5V41L24 39V18.5Z" fill="#2A094C" />
        <path d="M12 29L16 26.5L23 28.5V44L12 37V29Z" fill="#F86D50" />
        <rect x="15" y="30" width="2" height="4" rx="1" fill="#340B5D" />
        <rect x="19" y="31" width="2" height="4" rx="1" fill="#340B5D" />
        <path d="M36 19H38V26H36V19Z" fill="#2A094C" />
        <path d="M37.5 19.5H43.5L41.8 21.5L43.5 23.5H37.5V19.5Z" fill="#2A094C" />
        <path d="M30 33C30 28.6 33.4 25 37.5 25C41.6 25 45 28.6 45 33H30Z" fill="#FFFDF8" />
        <rect x="28" y="33" width="19" height="3" rx="1.5" fill="#FFFDF8" />
        <path
          d="M30 36H45V44H42V38.5C42 37.7 41.3 37 40.5 37C39.7 37 39 37.7 39 38.5V44H36V38.5C36 37.7 35.3 37 34.5 37C33.7 37 33 37.7 33 38.5V44H30V36Z"
          fill="#FFFDF8"
        />
        <path
          d="M17 44C17 39.5 20.5 36.5 24.5 36.5C27.5 36.5 30 38.5 31 41.5L19 49L17 44Z"
          fill="#16C88E"
        />
        <path
          d="M44 42C44.8 39.2 47.2 37.5 49.8 37.5C52.5 37.5 54.5 39.6 54.5 42.2L44 45V42Z"
          fill="#16C88E"
        />
        <path
          d="M21 50C28 45.5 38 42.8 49 43.5L32.5 58.5C31.5 59.4 30 59.3 29.1 58.4L21 50Z"
          fill="#9655E3"
        />
        <path
          d="M27.5 51.5L30.5 49.5M34 47.5L37.5 46M41 45L44 44.5"
          stroke="#FFFDF8"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <img
      src="/brand/chaukas-icon.png"
      alt=""
      aria-hidden="true"
      className={`${className} object-contain`}
    />
  );
}

export function ChaukasBrandLockup({
  className = 'h-9 sm:h-10 w-auto',
}: {
  className?: string;
}) {
  return (
    <span className="inline-flex items-center rounded-xl transition-colors dark:bg-[#FFFDF8] dark:px-2.5 dark:py-0.5">
      <img
        src="/brand/chaukas-logo.png"
        alt="ChaukasCitizen"
        className={`${className} object-contain`}
      />
    </span>
  );
}
