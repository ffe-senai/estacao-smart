"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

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

export function ThemeToggle() {
    const current = useShellTheme();
    const next = current === "dark" ? "light" : "dark";
    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={current === "dark" ? "Usar tema claro" : "Usar tema escuro"}
                        onClick={() => setTheme(next)}
                    />
                }
            >
                {current === "dark" ? <Sun /> : <Moon />}
            </TooltipTrigger>
            <TooltipContent>{current === "dark" ? "Tema claro" : "Tema escuro"}</TooltipContent>
        </Tooltip>
    );
}
