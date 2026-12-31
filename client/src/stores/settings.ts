import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import type { Language } from "@/i18n";
import { MODELS, type ModelType } from "@/types";

export type Theme = "light" | "dark" | "system";
export const themeAtom = atomWithStorage<Theme>("theme", "system", undefined, {
  getOnInit: true,
});
const media = window.matchMedia("(prefers-color-scheme: dark)");
const darkAtom = atom(media.matches);
darkAtom.onMount = (set) => {
  const sync = () => set(media.matches);
  sync();
  media.addEventListener("change", sync);
  return () => media.removeEventListener("change", sync);
};
export const resolvedThemeAtom = atom((get) => {
  const theme = get(themeAtom);
  if (theme === "dark" || theme === "light") return theme;
  return get(darkAtom) ? "dark" : "light";
});
export const languageAtom = atomWithStorage<Language>("language", "en");
export const modelAtom = atomWithStorage<ModelType>(
  "yukino_chatbot_model",
  MODELS.OPENAI_MODEL,
  undefined,
  { getOnInit: true },
);
