// @ts-check
// Executa (ou simula) os comandos que chegam do broker e monta o command.ack.
import { STATIONS, createEvent } from "@ffe-senai/smart40";

/** @typedef {import("@ffe-senai/smart40").StationId} StationId */
/** @typedef {import("@ffe-senai/smart40").CommandAckEvent} CommandAckEvent */
/** @typedef {import("./clp.js").CLP} CLP */

/** Ações que o agente sabe executar no CLP: variável e valor escritos. */
const ESCRITAS = /** @type {const} */ ({
  START: { tag: "statusOk", valor: true },
  STOP: { tag: "statusOk", valor: false },
  RESET: { tag: "emergencia", valor: false },
  EMERGENCY_STOP: { tag: "emergencia", valor: true },
});

/**
 * @param {string} commandId
 * @param {"SIMULATED" | "ACCEPTED" | "REJECTED"} result
 * @param {string} message
 * @returns {CommandAckEvent}
 */
const ack = (commandId, result, message) => createEvent("command.ack", { commandId, result, message }, "gateway");

/**
 * Trata uma mensagem recebida do broker. Retorna o ack a enviar, ou null se a mensagem não é um comando.
 * @param {any} msg mensagem já parseada (o broker acrescenta `origem` com o token do remetente)
 * @param {object} ctx
 * @param {string} ctx.unidade ex.: "unidade1"
 * @param {Partial<Record<StationId, CLP>>} ctx.clps
 * @param {boolean} ctx.permitirEscrita
 * @returns {Promise<CommandAckEvent | null>}
 */
export async function tratarComando(msg, { unidade, clps, permitirEscrita }) {
  if (msg?.type !== "command.requested" || typeof msg.data?.commandId !== "string") return null;
  const { commandId, action, station, simulation } = msg.data;

  if (typeof msg.origem !== "string" || !msg.origem.startsWith(`${unidade}-grupo`)) {
    return ack(commandId, "REJECTED", `Origem não autorizada: ${msg.origem}`);
  }

  const escrita = ESCRITAS[/** @type {keyof typeof ESCRITAS} */ (action)];
  if (!escrita) return ack(commandId, "REJECTED", `Ação não suportada pelo agente: ${action}`);

  // EMERGENCY_STOP vale para todas as estações; os demais exigem a estação de destino.
  /** @type {readonly StationId[] | null} */
  const destinos = action === "EMERGENCY_STOP" ? STATIONS : STATIONS.includes(station) ? [station] : null;
  if (!destinos) return ack(commandId, "REJECTED", "Informe a estação (station) do comando");

  const alvo = destinos.join(", ");
  if (simulation !== false) {
    return ack(commandId, "SIMULATED", `${action} em ${alvo} simulado (simulation: true)`);
  }
  if (!permitirEscrita) {
    return ack(commandId, "SIMULATED", `${action} em ${alvo} simulado: escrita no CLP desligada (PERMITIR_ESCRITA=false)`);
  }

  const falhas = [];
  for (const nome of destinos) {
    const ok = (await clps[nome]?.escrever(escrita.tag, escrita.valor)) ?? false;
    if (!ok) falhas.push(nome);
  }
  console.log(`[comando] ${action} em ${alvo} por ${msg.origem} -> ${falhas.length ? "falhou em " + falhas.join(", ") : "ok"}`);
  return falhas.length
    ? ack(commandId, "REJECTED", `${action} falhou em: ${falhas.join(", ")}`)
    : ack(commandId, "ACCEPTED", `${action} executado em ${alvo}`);
}
