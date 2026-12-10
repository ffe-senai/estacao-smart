"use client";

import { useEffect, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useBrokerStatus, type BrokerStatus } from "@/components/broker-connection";
import { cn } from "@/lib/utils";
import { useSimulatedAgent } from "@ffe-senai/smart40/react";
import { StatusLed, type LedStatus } from "@ffe-senai/smart40/ui-kit";

type Look = { label: string; led: LedStatus; blink?: boolean; text: string; help: string };

/** Cores de sinalização do tema (IEC 60073): verde normal, âmbar atenção, vermelho falha, cinza inativo. */
const LOOK: Record<BrokerStatus["state"], Look> = {
    CONNECTED: {
        label: "Conectado",
        led: "ok",
        text: "text-smart-text-secondary",
        help: "Broker conectado e telemetria chegando.",
    },
    CONNECTING: {
        label: "Conectando",
        led: "warning",
        blink: true,
        text: "text-smart-status-warning",
        help: "Tentando conectar ao broker.",
    },
    STALE: {
        label: "Dados congelados",
        led: "warning",
        text: "text-smart-status-warning",
        help: "Conectado ao broker, mas sem telemetria há mais de 3 s. Os valores na tela estão desatualizados.",
    },
    DISCONNECTED: {
        label: "Desconectado",
        led: "danger",
        text: "text-smart-status-danger",
        help: "Sem conexão com o broker. Reconectando automaticamente.",
    },
    OFF: {
        label: "Sem broker",
        led: "off",
        text: "text-smart-text-muted",
        help: "BROKER_URL não definida: o App Shell não conecta ao broker.",
    },
};

/** Agente simulado do Dev Tools: azul, para ninguém tomar os dados por dados da bancada. */
const SIMULATED: Look = {
    label: "Simulado",
    led: "info",
    text: "text-smart-accent-primary",
    help: "Agente simulado nesta aba (Dev Tools): os dados não vêm da bancada.",
};

/** Há quanto tempo chegou a última telemetria, atualizado a cada segundo. */
function useAge(timestamp?: string) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!timestamp) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [timestamp]);
    if (!timestamp) return null;
    const seconds = Math.max(0, Math.round((now - Date.parse(timestamp)) / 1000));
    return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min`;
}

/** Sinaleiro da conexão com o broker, no cabeçalho do App Shell. */
export function ConnectionIndicator() {
    const { state, lastTelemetryAt } = useBrokerStatus();
    const simulated = useSimulatedAgent();
    const look = simulated && state === "CONNECTED" ? SIMULATED : LOOK[state];
    const age = useAge(state === "CONNECTED" ? undefined : lastTelemetryAt);

    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <div
                        role="status"
                        aria-live="polite"
                        aria-label={`Broker: ${look.label}`}
                        className="flex h-9 shrink-0 items-center gap-2 rounded-(--smart-radius-sm) border border-smart-border-color bg-smart-bg-input px-2.5"
                    />
                }
            >
                <span aria-hidden className="inline-flex">
                    <StatusLed status={look.led} blink={look.blink} size={10} />
                </span>
                <span
                    className={cn(
                        "hidden text-xs font-semibold tracking-[0.05em] uppercase sm:inline",
                        look.text,
                    )}
                >
                    {look.label}
                </span>
            </TooltipTrigger>
            <TooltipContent>
                {look.help}
                {age && ` Última telemetria há ${age}.`}
            </TooltipContent>
        </Tooltip>
    );
}
