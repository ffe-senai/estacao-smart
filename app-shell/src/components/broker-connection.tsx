"use client";

import {
    connectBroker,
    createEvent,
    emit,
    isSimulatedAgentRunning,
    on,
    onSimulatedAgentChange,
    type BrokerConnection as Connection,
    type CommandRequestedEvent,
    type ConnectionState,
} from "@ffe-senai/smart40";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Abre a única conexão da página com o broker. Renderizado uma vez, no layout raiz.
 * Com o agente simulado ligado (Dev Tools), a conexão usa ele no lugar do broker.
 * Sem BROKER_URL e sem o agente simulado, o próprio shell responde os comandos: SIMULATED para
 * `simulation: true` e REJECTED para os reais, que não têm para onde ir.
 */
export function BrokerConnection() {
    useEffect(() => {
        if (brokerUrlDefined()) {
            const broker = connectBroker(brokerUrl);
            return () => broker.close();
        }

        console.info("[smart40] BROKER_URL não definida: o App Shell só conecta ao agente simulado do Dev Tools");
        let broker: Connection | null = null;
        let offOffline: (() => void) | null = null;
        const sync = (running: boolean) => {
            if (running) {
                offOffline?.();
                offOffline = null;
                broker ??= connectBroker(null);
            } else {
                broker?.close();
                broker = null;
                setStatus(OFF);
                offOffline ??= on("command.requested", answerOffline);
            }
        };
        // Assina antes de abrir a conexão: ao parar o agente, o shell fecha a conexão antes de ela reagir.
        const offSimulated = onSimulatedAgentChange(sync);
        sync(isSimulatedAgentRunning());
        return () => {
            offSimulated();
            offOffline?.();
            broker?.close();
        };
    }, []);
    return null;
}

function answerOffline(event: CommandRequestedEvent) {
    const { commandId, action, simulation } = event.data;
    emit(
        createEvent(
            "command.ack",
            simulation
                ? { commandId, result: "SIMULATED", message: `${action} simulado pelo App Shell (sem broker)` }
                : { commandId, result: "REJECTED", message: "Sem broker: só comandos simulados" },
        ),
    );
}

/** "OFF": o App Shell foi gerado sem BROKER_URL e não tenta conectar. */
export type BrokerStatus = { state: ConnectionState | "OFF"; lastTelemetryAt?: string };

const OFF: BrokerStatus = { state: "OFF" };
let current: BrokerStatus = brokerUrlDefined() ? { state: "DISCONNECTED" } : OFF;
const listeners = new Set<() => void>();

function brokerUrlDefined() {
    return typeof brokerUrl === "string" && brokerUrl !== "";
}

// Assina o bus no carregamento do módulo, antes de qualquer componente montar, para não perder
// o primeiro connection.state emitido pelo connectBroker.
if (typeof window !== "undefined") {
    on("connection.state", (event) =>
        setStatus({ state: event.data.state, lastTelemetryAt: event.data.lastTelemetryAt ?? current.lastTelemetryAt }),
    );
}

function setStatus(next: BrokerStatus) {
    current = next;
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** Estado atual da conexão com o broker, vindo dos eventos connection.state do bus. */
export function useBrokerStatus(): BrokerStatus {
    return useSyncExternalStore(
        subscribe,
        () => current,
        () => OFF,
    );
}
