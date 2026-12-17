let began: number | null = null;

/** Before React takes the page's own mark away: when its movement began, on the clock of `performance.now()`. */
export function noteBootMark(): void {
  const moving = document.querySelector('.obrix-boot path')?.getAnimations?.()[0];
  if (typeof moving?.currentTime === 'number') began = performance.now() - moving.currentTime;
}

/** How long it has been moving; 0 if the page had none. */
export const bootMarkAge = (): number => (began === null ? 0 : Math.round(performance.now() - began));
