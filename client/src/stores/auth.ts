import { atom, getDefaultStore } from "jotai";
import { queryClient } from "@/api/query-client";

const tokenAtom = atom<string | null>(localStorage.getItem("token"));
export const isAuthenticatedAtom = atom((get) => Boolean(get(tokenAtom)));

export const setTokenAtom = atom(null, (get, set, token: string | null) => {
  if (token === get(tokenAtom)) return;
  queryClient.clear();
  if (token) localStorage.setItem("token", token);
  else localStorage.removeItem("token");
  set(tokenAtom, token);
});

export function currentToken() {
  return getDefaultStore().get(tokenAtom);
}

export function expireToken(token: string | null) {
  if (
    token &&
    token === currentToken() &&
    localStorage.getItem("token") === token
  ) {
    getDefaultStore().set(setTokenAtom, null);
  }
}

window.addEventListener("storage", ({ key }) => {
  if (
    (key === "token" || key === null) &&
    localStorage.getItem("token") !== currentToken()
  )
    location.reload();
});
