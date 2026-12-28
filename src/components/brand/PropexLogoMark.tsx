export function PropexLogoMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-8 w-8 rounded-xl' : 'h-9 w-9 rounded-xl';
  const icon = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <div
      className={`${box} bg-white border border-slate-200 shadow-sm flex items-center justify-center shrink-0`}
    >
      <svg className={icon} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7 19V5H13.2C16.4 5 18.5 6.9 18.5 9.8C18.5 12.7 16.4 14.6 13.2 14.6H10.2V19H7ZM10.2 11.9H12.9C14.3 11.9 15.2 11.1 15.2 9.8C15.2 8.5 14.3 7.7 12.9 7.7H10.2V11.9Z"
          fill="#1E56C9"
        />
      </svg>
    </div>
  );
}
