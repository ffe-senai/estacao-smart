"use client";

import { connectBroker, createEvent, emit, on, type ConnectionState } from "@ffe-senai/smart40";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Abre a única conexão da página com o broker. Renderizado uma vez, no layout raiz.
 * Sem BROKER_URL (desenvolvimento com mocks), o próprio shell responde os comandos: SIMULATED para
 * `simulation: true` e REJECTED para os reais, que não têm para onde ir.
 */
export function BrokerConnection() {
    useEffect(() => {
        if (!brokerUrl) {
            console.info("[smart40] BROKER_URL não definida: o App Shell não conecta ao broker");
            return on("command.requested", (event) => {
                const { commandId, action, simulation } = event.data;
                emit(
                    createEvent(
                        "command.ack",
                        simulation
                            ? { commandId, result: "SIMULATED", message: `${action} simulado pelo App Shell (sem broker)` }
                            : { commandId, result: "REJECTED", message: "Sem broker: só comandos simulados" },
                    ),
                );
            });
        }
        const broker = connectBroker(brokerUrl);
        return () => broker.close();
    }, []);
    return null;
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
    on("connection.state", (event) => {
        current = { state: event.data.state, lastTelemetryAt: event.data.lastTelemetryAt ?? current.lastTelemetryAt };
        listeners.forEach((listener) => listener());
    });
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
