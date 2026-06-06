import clsx from 'clsx';

interface AegisLogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const sizes = {
  sm: 'h-6 w-6',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
};

export function AegisLogo({ className, showWordmark = true, size = 'md' }: AegisLogoProps) {
  return (
    <div className={clsx('inline-flex items-center gap-2.5', className)}>
      <svg
        className={clsx(sizes[size], 'flex-shrink-0')}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M16 2L4 8v8c0 7 5.3 13.5 12 15 6.7-1.5 12-8 12-15V8L16 2z"
          fill="#2188ff"
          stroke="#0d1117"
          strokeWidth="1.5"
        />
        <circle cx="11" cy="19" r="2" fill="#ffffff" />
        <circle cx="21" cy="13" r="2" fill="#ffffff" />
        <path
          d="M11 19C13.5 17 17 15.5 21 13"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M11 19C14 16.5 17.5 14.5 21 13"
          stroke="#7dd3fc"
          strokeWidth="1.25"
          strokeLinecap="round"
          opacity="0.85"
        />
      </svg>
      {showWordmark && (
        <span className="font-mono text-sm font-bold tracking-widest uppercase text-aegis-text">
          AegisRoute
        </span>
      )}
    </div>
  );
}
