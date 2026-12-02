/** Logotipo de finKO: letras en currentColor y la "O" en el azul de la marca. */
export function Logo({ className = 'h-7 w-auto' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 540 180" aria-hidden="true" focusable="false">
      <g fill="currentColor">
        <path d="M32 151V87H18V66h14V55c0-25 16-39 41-39 8 0 15 1 21 3l-3 22c-4-1-8-2-12-2-12 0-18 6-18 17v10h25v21H61v64z" />
        <circle cx="110" cy="41" r="14" />
        <path d="M96 66h28v85H96z" />
        <path d="M140 66h27v10c7-8 18-13 30-13 22 0 35 14 35 37v51h-28v-46c0-12-6-19-17-19-12 0-19 8-19 20v45h-28z" />
        <path d="M249 22h29v54l47-54h36l-54 62 57 67h-37l-49-58v58h-29z" />
      </g>
      <path d="M478 48A54 54 0 1 0 487 60" fill="none" stroke="#315EFB" strokeWidth="23" />
      <path d="M496 23h21v21h-21z" fill="#315EFB" />
    </svg>
  );
}
