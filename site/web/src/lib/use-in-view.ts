import { useEffect, useRef, useState } from 'react';

/** true la primera vez que el elemento entra en pantalla (animaciones de entrada de la plantilla). */
export function useInView<T extends Element>(threshold = 0.1) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || visible) return;
    if (!('IntersectionObserver' in window)) { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { threshold });
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold, visible]);
  return [ref, visible] as const;
}

export const reveal = (visible: boolean, hidden = 'opacity-0 translate-y-8') =>
  visible ? 'opacity-100 translate-y-0 translate-x-0' : hidden;
