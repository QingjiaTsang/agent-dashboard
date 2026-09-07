import { useEffect, useRef, type RefObject } from "react";

export function useScrollToBottom(): [
  RefObject<HTMLDivElement | null>,
  RefObject<HTMLDivElement | null>,
] {
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const end = endRef.current;

    if (container && end) {
      let following = true;
      const onScroll = () => {
        following =
          container.scrollHeight -
            container.scrollTop -
            container.clientHeight <
          80;
      };
      container.addEventListener("scroll", onScroll, { passive: true });
      const observer = new MutationObserver(() => {
        if (following)
          end.scrollIntoView({ behavior: "instant", block: "end" });
      });

      observer.observe(container, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true,
      });

      return () => {
        observer.disconnect();
        container.removeEventListener("scroll", onScroll);
      };
    }
  }, []);

  return [containerRef, endRef];
}
