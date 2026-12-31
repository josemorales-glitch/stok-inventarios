interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 28 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7"
        fill="#11111A"
        stroke="#2E2A45"
        strokeWidth="1.2"
      />
      <path
        d="M16 6.5L24.5 11.4V20.6L16 25.5L7.5 20.6V11.4L16 6.5Z"
        stroke="#A78BFA"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M16 11L20.5 13.6V18.4L16 21L11.5 18.4V13.6L16 11Z"
        fill="#7C3AED"
      />
    </svg>
  );
}
