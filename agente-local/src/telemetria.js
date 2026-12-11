// @ts-check
// Converte as leituras dos CLPs em eventos do contrato @ffe-senai/smart40.
// A tradução é a do pacote, a mesma do agente simulado do navegador:
// - status: emergência → EMERGENCY, statusOk → RUNNING, senão IDLE; sem leitura → OFFLINE;
// - `mode` vai como MANUAL e `safetyInterlockOk` é o inverso da emergência, até existirem variáveis para isso;
// - o robô só tem posição cartesiana e garra; juntas, velocidade e programa vão zerados/UNKNOWN.
export {
  stationStatus as traduzirStatus,
  stationTelemetry as telemetriaEstacao,
  robotTelemetry as telemetriaRobo,
} from "@ffe-senai/smart40";
