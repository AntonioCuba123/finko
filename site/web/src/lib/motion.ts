/** false si la persona pidió reducir el movimiento: las animaciones ASCII dibujan un solo cuadro. */
export const motionAllowed = () =>
  typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
