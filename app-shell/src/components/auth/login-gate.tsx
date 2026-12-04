"use client";

import { LogOut, LockKeyhole } from "lucide-react";
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Autenticação simples do App Shell: nome do operador + PIN da turma.
 *
 * O PIN é conferido no navegador contra SHELL_PIN_SHA256 (hash SHA-256 em hex, definido no build).
 * Isso identifica quem está operando e evita uso casual; NÃO é segurança de verdade: o hash vai no
 * bundle e um PIN curto se descobre por força bruta. Para fechar o acesso, use a proteção de deploy
 * da Vercel. Sem SHELL_PIN_SHA256, não há login (desenvolvimento).
 */

const SESSION_KEY = "smart40:operator";
type Session = { name: string; since: string };

let session: Session | null = readSession();
const listeners = new Set<() => void>();

function readSession(): Session | null {
    try {
        const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(SESSION_KEY) : null;
        return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
        return null;
    }
}

function setSession(next: Session | null) {
    session = next;
    try {
        if (next) sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
        else sessionStorage.removeItem(SESSION_KEY);
    } catch {
        // sem storage: a sessão dura até recarregar
    }
    listeners.forEach((listener) => listener());
}

export function useOperator(): Session | null {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => session,
        () => null,
    );
}

export const authEnabled = () => typeof shellPinSha256 === "string" && shellPinSha256 !== "";

async function sha256(text: string) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function LoginGate({ children }: { children: ReactNode }) {
    const operator = useOperator();
    if (!authEnabled() || operator) return children;
    return <LoginForm />;
}

function LoginForm() {
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const name = String(form.get("name") ?? "").trim();
        const pin = String(form.get("pin") ?? "");
        if (!name) return setError("Informe seu nome.");
        setBusy(true);
        const ok = (await sha256(pin)) === shellPinSha256.toLowerCase();
        setBusy(false);
        if (!ok) return setError("PIN incorreto.");
        setSession({ name, since: new Date().toISOString() });
    };

    return (
        <main className="flex min-h-dvh items-center justify-center bg-smart-bg-app p-4">
            <form
                onSubmit={submit}
                className="flex w-full max-w-sm flex-col gap-4 rounded-(--smart-radius-md) border border-smart-border-color bg-smart-bg-surface p-6 shadow-(--smart-shadow-card)"
            >
                <div className="flex items-center gap-3">
                    <img src="/logos/smart_cube.png" alt="" width={40} height={40} />
                    <div>
                        <h1 className="text-sm font-semibold tracking-wider text-smart-text-primary uppercase">
                            Estação SMART 4.0
                        </h1>
                        <p className="text-xs text-smart-text-secondary">Entrar no painel de controle</p>
                    </div>
                </div>
                <label className="flex flex-col gap-1.5 text-xs font-semibold tracking-[0.05em] text-smart-text-secondary uppercase">
                    Operador
                    <input
                        name="name"
                        autoComplete="name"
                        required
                        className="h-10 rounded-(--smart-radius-sm) border border-smart-border-color bg-smart-bg-input px-3 text-sm font-normal tracking-normal text-smart-text-primary normal-case focus-visible:outline-2 focus-visible:outline-smart-border-focus"
                    />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-semibold tracking-[0.05em] text-smart-text-secondary uppercase">
                    PIN da turma
                    <input
                        name="pin"
                        type="password"
                        inputMode="numeric"
                        autoComplete="current-password"
                        required
                        className="h-10 rounded-(--smart-radius-sm) border border-smart-border-color bg-smart-bg-input px-3 font-mono text-sm text-smart-text-primary focus-visible:outline-2 focus-visible:outline-smart-border-focus"
                    />
                </label>
                {error && (
                    <p role="alert" className="text-sm text-smart-status-danger">
                        {error}
                    </p>
                )}
                <Button type="submit" disabled={busy} className="h-10">
                    <LockKeyhole /> Entrar
                </Button>
            </form>
        </main>
    );
}

/** Nome do operador e botão de sair, no cabeçalho. */
export function OperatorBadge() {
    const operator = useOperator();
    if (!authEnabled() || !operator) return null;
    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Sair (operador: ${operator.name})`}
                        onClick={() => setSession(null)}
                    />
                }
            >
                <span className="hidden max-w-32 truncate text-xs lg:inline">{operator.name}</span>
                <LogOut />
            </TooltipTrigger>
            <TooltipContent>Sair ({operator.name})</TooltipContent>
        </Tooltip>
    );
}
