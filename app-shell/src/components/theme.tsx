"use client";

import { useSyncExternalStore } from "react";

/** Tema do App Shell: escuro (padrão, painel industrial) ou claro. Fica salvo neste navegador. */
export type ShellTheme = "dark" | "light";

const KEY = "smart40:theme";
let theme: ShellTheme = read();
const listeners = new Set<() => void>();

function read(): ShellTheme {
    try {
        return typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "light" ? "light" : "dark";
    } catch {
        return "dark";
    }
}

export function setTheme(next: ShellTheme) {
    theme = next;
    try {
        localStorage.setItem(KEY, next);
    } catch {
        // sem storage: vale até recarregar
    }
    listeners.forEach((listener) => listener());
}

export function useShellTheme(): ShellTheme {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => theme,
        () => "dark",
    );
}
