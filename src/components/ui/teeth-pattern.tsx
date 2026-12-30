/** The faint teeth-and-mirrors pattern behind the pages without an account (sign-in, booking), in the palette's link color (it shows on dark pages too). */
export function TeethPattern() {
  return (
    <svg aria-hidden className="pointer-events-none fixed inset-0 -z-1 h-full w-full text-link opacity-9">
      <defs>
        <pattern id="sd-teeth" width="78" height="78" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path
              transform="translate(8 8) scale(1.1)"
              d="M7 3c-2.5 0-4 2-4 4.5 0 2.2.8 3.6 1.4 5.6.5 1.8.6 3.6 1 5.4.3 1.5.9 2.5 1.8 2.5 1.2 0 1.4-1.6 1.7-3.4.3-1.6.7-3.1 2.1-3.1s1.8 1.5 2.1 3.1c.3 1.8.5 3.4 1.7 3.4.9 0 1.5-1 1.8-2.5.4-1.8.5-3.6 1-5.4.6-2 1.4-3.4 1.4-5.6C21 5 19.5 3 17 3c-1.8 0-2.8 1-5 1S8.8 3 7 3z"
            />
            <path transform="translate(46 44)" d="M4 20 14 10M14 10a4 4 0 1 0 5.6-5.6A4 4 0 0 0 14 10z" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#sd-teeth)" />
    </svg>
  );
}
