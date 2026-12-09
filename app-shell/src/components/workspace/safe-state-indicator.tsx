"use client";

import { useSafeState } from "@ffe-senai/smart40/react";
import { ShieldAlert } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Selo "Safe State" no cabeçalho, visível enquanto os comandos estão bloqueados.
 * A falta de conexão já aparece no indicador do broker; o selo lista todos os motivos.
 */
export function SafeStateIndicator() {
    const safe = useSafeState();
    if (!safe.active || safe.reasons.some((reason) => reason.code === "NO_BROKER")) return null;

    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <div
                        role="status"
                        aria-live="assertive"
                        aria-label={`Safe State: ${safe.reasons.map((reason) => reason.message).join("; ")}`}
                        className="flex h-9 shrink-0 items-center gap-1.5 rounded-(--smart-radius-sm) border border-smart-status-danger/70 bg-smart-status-danger/10 px-2.5 text-smart-status-danger"
                    />
                }
            >
                <ShieldAlert aria-hidden className="size-4" />
                <span className="hidden text-xs font-semibold tracking-[0.05em] uppercase md:inline">Safe State</span>
            </TooltipTrigger>
            <TooltipContent>
                <div className="flex max-w-72 flex-col gap-1">
                    <p className="font-semibold">Comandos bloqueados, exceto parada e reset</p>
                    <ul className="list-disc ps-4">
                        {safe.reasons.map((reason) => (
                            <li key={`${reason.code}:${reason.station ?? ""}`}>{reason.message}</li>
                        ))}
                    </ul>
                </div>
            </TooltipContent>
        </Tooltip>
    );
}
