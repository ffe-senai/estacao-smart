"use client";

import { connectBroker } from "@ffe-senai/smart40";
import { useEffect } from "react";

/**
 * A única conexão da página com o broker (BROKER_URL). Repassa a telemetria para o bus SMART 4.0
 * e envia os comandos dos módulos; os módulos só usam `on` e `emit` do @ffe-senai/smart40.
 */
export function BrokerConnection() {
    useEffect(() => {
        if (!brokerUrl) {
            console.info("[smart40] BROKER_URL não definida: o App Shell não conecta ao broker");
            return;
        }
        const broker = connectBroker(brokerUrl);
        return () => broker.close();
    }, []);
    return null;
}
