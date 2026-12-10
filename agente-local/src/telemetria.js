// @ts-check
// Converte as leituras dos CLPs em eventos do contrato @ffe-senai/smart40.
import { createEvent } from "@ffe-senai/smart40";

/** @typedef {import("@ffe-senai/smart40").StationId} StationId */
/** @typedef {import("@ffe-senai/smart40").MachineStatus} MachineStatus */
/** @typedef {import("@ffe-senai/smart40").MachineTelemetryEvent} MachineTelemetryEvent */
/** @typedef {import("@ffe-senai/smart40").RobotTelemetryEvent} RobotTelemetryEvent */
/** @typedef {Record<string, unknown>} Valores */

/**
 * @param {Valores | null} valores leitura do CLP, ou null se o CLP não respondeu
 * @returns {MachineStatus}
 */
export function traduzirStatus(valores) {
  if (!valores) return "OFFLINE";
  if (valores.emergencia === true) return "EMERGENCY";
  if (valores.statusOk === true) return "RUNNING";
  return "IDLE";
}

/**
 * Telemetria de uma estação.
 * O CLP não informa modo de operação nem intertravamento: `mode` vai como MANUAL e
 * `safetyInterlockOk` é o inverso da emergência, até existirem variáveis para isso.
 * @param {StationId} station
 * @param {Valores | null} valores
 * @returns {MachineTelemetryEvent}
 */
export function telemetriaEstacao(station, valores) {
  const emergencia = valores?.emergencia === true;
  return createEvent(
    "machine.telemetry",
    {
      station,
      status: traduzirStatus(valores),
      mode: "MANUAL",
      emergencyActive: emergencia,
      safetyInterlockOk: valores ? !emergencia : false,
      alarmCodes: [],
    },
    "gateway",
  );
}

/**
 * Telemetria do robô, a partir do CLP da montagem.
 * O CLP só tem posição cartesiana e garra; juntas, velocidade e programa vão zerados/UNKNOWN.
 * @param {Valores} valores
 * @returns {RobotTelemetryEvent}
 */
export function telemetriaRobo(valores) {
  const num = (/** @type {unknown} */ v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return createEvent(
    "robot.telemetry",
    {
      jointAnglesDeg: [0, 0, 0, 0, 0, 0],
      cartesianMm: { x: num(valores.robotX), y: num(valores.robotY), z: num(valores.robotZ) },
      gripper: valores.garraFechada === true ? "CLOSED" : valores.garraFechada === false ? "OPEN" : "UNKNOWN",
      speedPercent: 0,
      programStatus: "UNKNOWN",
    },
    "gateway",
  );
}
