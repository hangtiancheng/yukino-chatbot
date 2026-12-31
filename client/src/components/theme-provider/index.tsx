import { resolvedThemeAtom } from "@/stores/settings";
import { useAtomValue } from "jotai";
import { useEffect, type PropsWithChildren } from "react";

function ThemeProvider({ children }: PropsWithChildren) {
  const resolvedTheme = useAtomValue(resolvedThemeAtom);

  useEffect(() => {
    const root = window.document.documentElement;

    root.classList.remove("light", "dark");

    root.classList.add(resolvedTheme);

    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute(
        "content",
        resolvedTheme === "dark" ? "#292120" : "#fdf3f1",
      );
    }
  }, [resolvedTheme]);

  return <>{children}</>;
}

export default ThemeProvider;
