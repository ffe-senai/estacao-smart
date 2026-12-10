"use client";

import {
    EVENT_TYPES,
    STATIONS,
    isSimulatedAgentRunning,
    on,
    type CommandAckEvent,
    type CommandRequestedEvent,
    type MachineStatus,
    type MachineTelemetryEvent,
    type RobotProgramStatus,
    type RobotTelemetryEvent,
    type Smart40Event,
    type StationId,
} from "@ffe-senai/smart40";
import { useSimulatedAgent } from "@ffe-senai/smart40/react";
import { StatusLed, type LedStatus } from "@ffe-senai/smart40/ui-kit";
import { Pause, Play, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBrokerStatus } from "@/components/broker-connection";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Janela AGENTE: monitora o que passa pelo bus do App Shell, de e para o agente local.
 * Só observa: não envia comando nem evento.
 */

const MAX_LOG = 300;
const MAX_COMMANDS = 20;
/** O bus recebe ~10 eventos/s (5 por ciclo de 500 ms): a tela junta e redesenha a cada 250 ms. */
const FLUSH_MS = 250;
/** Mesmo limite do detector de dados congelados (6 ciclos de 500 ms). */
const STALE_MS = 3000;

type Origin = "agente" | "simulado" | "modulo" | "shell" | "mock";
type Entry = { seq: number; at: number; origin: Origin; event: Smart40Event };
type CommandRow = { request: CommandRequestedEvent; sentAt: number; ack?: CommandAckEvent; ackAt?: number };
type Filter = "todos" | "telemetria" | "comandos" | "conexao";

const STATION_NAME: Record<StationId, string> = {
    estoque: "Estoque",
    processo: "Processo",
    montagem: "Montagem",
    expedicao: "Expedição",
};

const ORIGIN_LABEL: Record<Origin, string> = {
    agente: "Agente",
    simulado: "Agente simulado",
    modulo: "Módulo",
    shell: "App Shell",
    mock: "Dev Tools",
};

const ORIGIN_CLASS: Record<Origin, string> = {
    agente: "text-smart-status-ok",
    simulado: "text-smart-text-digital",
    modulo: "text-smart-accent-primary",
    shell: "text-smart-text-secondary",
    mock: "text-smart-status-warning",
};

const FILTERS: { id: Filter; label: string; types: readonly Smart40Event["type"][] }[] = [
    { id: "todos", label: "Todos", types: EVENT_TYPES },
    { id: "telemetria", label: "Telemetria", types: ["machine.telemetry", "robot.telemetry"] },
    { id: "comandos", label: "Comandos", types: ["command.requested", "command.ack"] },
    { id: "conexao", label: "Conexão", types: ["connection.state"] },
];

function originOf(event: Smart40Event): Origin {
    switch (event.type) {
        case "command.requested":
            return "modulo";
        case "connection.state":
            return "shell";
        case "command.ack":
            // O App Shell também responde: recusa em Safe State e, sem broker, os simulados.
            return event.source === "gateway" && !event.data.message?.startsWith("Safe State") ? "agente" : "shell";
        case "machine.telemetry":
        case "robot.telemetry":
            return event.source === "gateway" ? "agente" : "mock";
        default:
            return event.source === "gateway" ? "agente" : "modulo";
    }
}

function summary(event: Smart40Event): string {
    switch (event.type) {
        case "machine.telemetry": {
            const { station, status, alarmCodes } = event.data;
            return `${STATION_NAME[station]} · ${status}${alarmCodes.length ? ` · ${alarmCodes.join(", ")}` : ""}`;
        }
        case "robot.telemetry":
            return `Robô · ${event.data.programStatus} · garra ${event.data.gripper}`;
        case "command.requested": {
            const { action, station, sourceModule, simulation } = event.data;
            return [action, station && STATION_NAME[station], sourceModule, simulation && "simulado"]
                .filter(Boolean)
                .join(" · ");
        }
        case "command.ack":
            return `${event.data.result}${event.data.message ? ` · ${event.data.message}` : ""}`;
        case "connection.state":
            return event.data.state;
        case "traceability.piece-scanned":
            return `Peça ${event.data.pieceId} · ${event.data.result}`;
        case "expedition.metrics":
            return `${event.data.producedTotal} produzidas · ${event.data.piecesPerMinute}/min`;
    }
}

const ROBOT_LED: Record<RobotProgramStatus, LedStatus> = {
    RUNNING: "ok",
    IDLE: "info",
    PAUSED: "warning",
    FAULT: "danger",
    UNKNOWN: "warning",
};

const STATUS_LED: Partial<Record<MachineStatus, LedStatus>> = {
    RUNNING: "ok",
    IDLE: "info",
    EMERGENCY: "danger",
    SAFETY_FAULT: "danger",
    ALARM: "danger",
    UNKNOWN: "warning",
    OFFLINE: "off",
};

function time(at: number) {
    const date = new Date(at);
    return `${date.toLocaleTimeString("pt-BR")}.${String(date.getMilliseconds()).padStart(3, "0")}`;
}

const decimal = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function age(from: number | undefined, now: number) {
    if (from === undefined) return "—";
    const seconds = (now - from) / 1000;
    return seconds < 60 ? `${decimal(seconds)} s` : `${Math.floor(seconds / 60)} min`;
}

/** Guarda tudo numa ref e só avisa o React a cada FLUSH_MS. */
function useAgentMonitor() {
    const store = useRef({
        seq: 0,
        log: [] as Entry[],
        stations: new Map<StationId, { data: MachineTelemetryEvent["data"]; at: number }>(),
        robot: undefined as { data: RobotTelemetryEvent["data"]; at: number } | undefined,
        commands: new Map<string, CommandRow>(),
        lastAgentAt: undefined as number | undefined,
        agentHits: [] as number[],
        paused: false,
        dirty: true,
    });
    const [, redraw] = useState(0);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const s = store.current;
        const record = (event: Smart40Event) => {
            const at = Date.now();
            const found = originOf(event);
            // Com o agente simulado ligado, o que vem "do agente" vem dele.
            const origin: Origin = found === "agente" && isSimulatedAgentRunning() ? "simulado" : found;
            if (origin === "agente" || origin === "simulado") {
                s.lastAgentAt = at;
                s.agentHits.push(at);
            }
            if (event.type === "machine.telemetry") s.stations.set(event.data.station, { data: event.data, at });
            if (event.type === "robot.telemetry") s.robot = { data: event.data, at };
            if (event.type === "command.requested") {
                s.commands.set(event.data.commandId, { request: event, sentAt: at });
                while (s.commands.size > MAX_COMMANDS) s.commands.delete(s.commands.keys().next().value!);
            }
            if (event.type === "command.ack") {
                const row = s.commands.get(event.data.commandId);
                if (row && !row.ack) Object.assign(row, { ack: event, ackAt: at });
            }
            if (!s.paused) {
                s.log.unshift({ seq: ++s.seq, at, origin, event });
                if (s.log.length > MAX_LOG) s.log.length = MAX_LOG;
            }
            s.dirty = true;
        };
        const offs = EVENT_TYPES.map((type) => on(type, record as (event: Smart40Event) => void));
        const timer = setInterval(() => {
            const at = Date.now();
            s.agentHits = s.agentHits.filter((hit) => at - hit < 5000);
            setNow(at);
            if (s.dirty) {
                s.dirty = false;
                redraw((n) => n + 1);
            }
        }, FLUSH_MS);
        return () => {
            offs.forEach((off) => off());
            clearInterval(timer);
        };
    }, []);

    const s = store.current;
    return {
        now,
        log: s.log,
        stations: s.stations,
        robot: s.robot,
        commands: [...s.commands.values()].reverse(),
        lastAgentAt: s.lastAgentAt,
        rate: s.agentHits.length / 5,
        paused: s.paused,
        setPaused(paused: boolean) {
            s.paused = paused;
            redraw((n) => n + 1);
        },
        clear() {
            s.log = [];
            s.commands.clear();
            redraw((n) => n + 1);
        },
    };
}

export default function Agente() {
    const monitor = useAgentMonitor();
    const broker = useBrokerStatus();
    const simulated = useSimulatedAgent();
    const [filter, setFilter] = useState<Filter>("todos");
    const [selected, setSelected] = useState<number | null>(null);
    const { now } = monitor;

    const silent = monitor.lastAgentAt === undefined || now - monitor.lastAgentAt > STALE_MS;
    const [led, label]: [LedStatus, string] =
        broker.state === "OFF"
            ? ["off", "Sem broker"]
            : broker.state === "DISCONNECTED"
              ? ["danger", "Broker desconectado"]
              : broker.state === "CONNECTING"
                ? ["warning", "Conectando ao broker"]
                : silent
                  ? ["warning", "Agente sem telemetria"]
                  : ["ok", simulated ? "Agente simulado online" : "Agente online"];

    const types = FILTERS.find((f) => f.id === filter)!.types;
    const rows = monitor.log.filter((entry) => types.includes(entry.event.type));
    const detail = monitor.log.find((entry) => entry.seq === selected);

    return (
        <div className="flex min-h-full flex-col gap-3 p-3 text-sm">
            {/* Estado do agente */}
            <section className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-(--smart-radius-md) border border-smart-border-color bg-smart-bg-input px-3 py-2">
                <span className="inline-flex items-center gap-2 font-semibold tracking-[0.05em] uppercase">
                    <StatusLed status={led} blink={led === "warning"} size={10} />
                    {label}
                </span>
                <Stat label="Última telemetria" value={`há ${age(monitor.lastAgentAt, now)}`} />
                <Stat label="Eventos do agente" value={`${decimal(monitor.rate)}/s`} />
            </section>

            {/* Estações e robô */}
            <section className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Estações">
                {STATIONS.map((station) => {
                    const last = monitor.stations.get(station);
                    const stale = !last || now - last.at > STALE_MS;
                    return (
                        <Card
                            key={station}
                            title={STATION_NAME[station]}
                            led={stale ? "off" : (STATUS_LED[last.data.status] ?? "warning")}
                            value={last?.data.status ?? "—"}
                            note={last ? `há ${age(last.at, now)}` : "sem dados"}
                        />
                    );
                })}
                <Card
                    title="Robô"
                    led={!monitor.robot || now - monitor.robot.at > STALE_MS ? "off" : ROBOT_LED[monitor.robot.data.programStatus]}
                    value={monitor.robot?.data.programStatus ?? "—"}
                    note={monitor.robot ? `há ${age(monitor.robot.at, now)}` : "sem dados"}
                />
            </section>

            {/* Comandos e respostas */}
            <section className="flex flex-col gap-1.5">
                <h3 className="text-xs font-semibold tracking-[0.06em] text-smart-text-secondary uppercase">
                    Comandos
                </h3>
                {monitor.commands.length === 0 ? (
                    <p className="text-xs text-smart-text-muted">Nenhum comando desde que a janela abriu.</p>
                ) : (
                    <div className="overflow-auto rounded-(--smart-radius-md) border border-smart-border-color">
                        <table className="w-full text-xs">
                            <thead className="bg-smart-bg-input text-left text-smart-text-secondary">
                                <tr>
                                    <Th>Hora</Th>
                                    <Th>Ação</Th>
                                    <Th>Módulo</Th>
                                    <Th>Resposta</Th>
                                    <Th className="text-right">Tempo</Th>
                                </tr>
                            </thead>
                            <tbody>
                                {monitor.commands.map(({ request, sentAt, ack, ackAt }) => (
                                    <tr key={request.data.commandId} className="border-t border-smart-border-color">
                                        <Td className="font-mono">{time(sentAt)}</Td>
                                        <Td>
                                            {request.data.action}
                                            {request.data.station && ` · ${STATION_NAME[request.data.station]}`}
                                            {request.data.simulation && (
                                                <span className="text-smart-text-muted"> · simulado</span>
                                            )}
                                        </Td>
                                        <Td>{request.data.sourceModule}</Td>
                                        <Td
                                            className={cn(
                                                ack?.data.result === "ACCEPTED" && "text-smart-status-ok",
                                                ack?.data.result === "REJECTED" && "text-smart-status-danger",
                                                !ack && "text-smart-status-warning",
                                            )}
                                            title={ack?.data.message}
                                        >
                                            {ack ? ack.data.result : "aguardando"}
                                        </Td>
                                        <Td className="text-right font-mono">
                                            {ack && ackAt !== undefined ? `${ackAt - sentAt} ms` : age(sentAt, now)}
                                        </Td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* Log de eventos */}
            <section className="flex min-h-48 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="mr-auto text-xs font-semibold tracking-[0.06em] text-smart-text-secondary uppercase">
                        Eventos
                    </h3>
                    <div role="radiogroup" aria-label="Filtro" className="flex gap-1">
                        {FILTERS.map((f) => (
                            <Button
                                key={f.id}
                                role="radio"
                                aria-checked={filter === f.id}
                                size="xs"
                                variant={filter === f.id ? "secondary" : "ghost"}
                                onClick={() => setFilter(f.id)}
                            >
                                {f.label}
                            </Button>
                        ))}
                    </div>
                    <Button size="xs" variant="outline" onClick={() => monitor.setPaused(!monitor.paused)}>
                        {monitor.paused ? <Play /> : <Pause />}
                        {monitor.paused ? "Retomar" : "Pausar"}
                    </Button>
                    <Button size="xs" variant="outline" onClick={monitor.clear}>
                        <Trash2 /> Limpar
                    </Button>
                </div>
                <div className="min-h-32 flex-1 overflow-auto rounded-(--smart-radius-md) border border-smart-border-color">
                    <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-smart-bg-input text-left text-smart-text-secondary">
                            <tr>
                                <Th>Hora</Th>
                                <Th>Origem</Th>
                                <Th>Evento</Th>
                                <Th>Resumo</Th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="px-2 py-4 text-center text-smart-text-muted">
                                        {monitor.paused ? "Pausado." : "Aguardando eventos…"}
                                    </td>
                                </tr>
                            )}
                            {rows.map((entry) => (
                                <tr
                                    key={entry.seq}
                                    onClick={() => setSelected(entry.seq === selected ? null : entry.seq)}
                                    className={cn(
                                        "cursor-pointer border-t border-smart-border-color hover:bg-smart-bg-surface-hover",
                                        entry.seq === selected && "bg-smart-bg-surface-hover",
                                    )}
                                >
                                    <Td className="font-mono whitespace-nowrap">{time(entry.at)}</Td>
                                    <Td className={cn("whitespace-nowrap", ORIGIN_CLASS[entry.origin])}>
                                        {ORIGIN_LABEL[entry.origin]}
                                    </Td>
                                    <Td className="font-mono whitespace-nowrap">{entry.event.type}</Td>
                                    <Td>{summary(entry.event)}</Td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {detail && (
                    <pre className="max-h-56 overflow-auto rounded-(--smart-radius-md) border border-smart-border-color bg-smart-bg-input p-2 font-mono text-[11px] text-smart-text-secondary">
                        {JSON.stringify(detail.event, null, 2)}
                    </pre>
                )}
            </section>
        </div>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <span className="text-xs text-smart-text-muted">
            {label}: <span className="font-mono text-smart-text-primary">{value}</span>
        </span>
    );
}

function Card({ title, led, value, note }: { title: string; led: LedStatus; value: string; note: string }) {
    return (
        <div className="flex flex-col gap-0.5 rounded-(--smart-radius-md) border border-smart-border-color bg-smart-bg-surface px-2.5 py-2">
            <span className="text-[11px] font-semibold tracking-[0.06em] text-smart-text-secondary uppercase">{title}</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                <StatusLed status={led} size={8} />
                {value}
            </span>
            <span className="text-[11px] text-smart-text-muted">{note}</span>
        </div>
    );
}

function Th({ children, className }: { children: ReactNode; className?: string }) {
    return <th className={cn("px-2 py-1.5 font-semibold", className)}>{children}</th>;
}

function Td({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
    return (
        <td className={cn("px-2 py-1", className)} title={title}>
            {children}
        </td>
    );
}
