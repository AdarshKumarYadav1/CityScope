/**
 * Fixed full-viewport softly blurred pastel background layer rendered behind
 * frosted admin and authority dashboard pages.
 */
export function DashboardAmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="absolute -top-24 left-[14%] h-96 w-96 rounded-full bg-[#F1D995]/75 dark:bg-[#6E5824]/35 blur-[72px]" />
      <div className="absolute top-[8%] -right-16 h-[28rem] w-[28rem] rounded-full bg-[#65CFC6]/55 dark:bg-[#286D67]/30 blur-[76px]" />
      <div className="absolute top-[40%] left-[24%] h-88 w-88 rounded-full bg-[#A9B6E8]/55 dark:bg-[#495587]/28 blur-[76px]" />
      <div className="absolute bottom-[6%] right-[14%] h-96 w-96 rounded-full bg-[#E9BDB4]/62 dark:bg-[#6B423D]/28 blur-[76px]" />
      <div className="absolute -bottom-24 left-[6%] h-[28rem] w-[28rem] rounded-full bg-[#C9DECE]/80 dark:bg-[#286D67]/28 blur-[72px]" />
      <div className="absolute inset-0 bg-[#F7F2E6]/25 dark:bg-[#141A18]/35 backdrop-blur-2xl" />
    </div>
  );
}
