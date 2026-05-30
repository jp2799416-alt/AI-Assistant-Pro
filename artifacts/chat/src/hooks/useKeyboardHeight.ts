import { useState, useEffect } from "react";

export function useKeyboardHeight() {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    function update() {
      // The gap between the layout viewport and the visual viewport bottom
      // is the virtual keyboard height (plus any browser chrome offset)
      const layoutHeight = window.innerHeight;
      const visibleBottom = vv!.offsetTop + vv!.height;
      const kbHeight = Math.max(0, layoutHeight - visibleBottom);
      setKeyboardHeight(kbHeight);
    }

    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();

    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return keyboardHeight;
}
