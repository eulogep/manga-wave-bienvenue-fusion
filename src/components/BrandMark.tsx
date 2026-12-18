/** One manga panel, cut on the diagonal, with the wave breaking across it. */
export const BrandMark = ({ size = 34 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
    <path d="M0 0h40v31L31 40H0Z" fill="#ff4b33" />
    <path d="M0 29C5 13 17 5 27 10c6 3 7 10 2 12-4 1-7-2-5-5-6-1-9 8-3 12 5 4 13 2 19-3v5l-9 9H0Z" fill="#131216" />
    <path d="M4 33c5 3 10 3 14 1" stroke="#f7f5f2" strokeWidth="2.4" strokeLinecap="round" fill="none" />
  </svg>
);

export const BrandName = () => (
  <span className="font-editorial whitespace-nowrap text-[17px] leading-none text-white">Manga Wave</span>
);
