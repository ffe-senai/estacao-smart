// @ts-check
import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { WebSocketServer } from "ws";
import { iniciarAgente } from "../src/agente.js";
import { tratarComando } from "../src/comandos.js";
import { telemetriaEstacao, telemetriaRobo, traduzirStatus } from "../src/telemetria.js";

/** CLP falso: guarda escritas e devolve os valores configurados. */
class CLPFalso {
  /** @param {string} nome @param {Record<string, unknown>} valores @param {boolean} [online] */
  constructor(nome, valores, online = true) {
    this.nome = nome;
    this.valores = valores;
    this.online = online;
    this.conectado = false;
    /** @type {[string, unknown][]} */
    this.escritas = [];
  }
  async conectar() { this.conectado = this.online; return this.conectado; }
  async ler() { return this.conectado ? { ...this.valores } : null; }
  /** @param {string} tag @param {unknown} valor */
  async escrever(tag, valor) { this.escritas.push([tag, valor]); return this.conectado; }
  desconectar() { this.conectado = false; }
}

const novosCLPs = () => ({
  estoque: new CLPFalso("estoque", { statusOk: true, emergencia: false }),
  processo: new CLPFalso("processo", { statusOk: false, emergencia: false }),
  montagem: new CLPFalso("montagem", { statusOk: true, emergencia: true, garraFechada: true, robotX: 1.5, robotY: 2, robotZ: 3 }),
  expedicao: new CLPFalso("expedicao", {}, false),
});

/** @param {Partial<{ action: string, station: string, simulation: boolean }>} data @param {string} [origem] */
const comando = (data, origem = "unidade1-grupo2") => ({
  type: "command.requested",
  data: { commandId: "c1", target: "machine", action: "START", sourceModule: "ihm", simulation: false, ...data },
  origem,
});

test("status: emergência > operando > aguardando; sem leitura = OFFLINE", () => {
  assert.equal(traduzirStatus({ statusOk: true, emergencia: true }), "EMERGENCY");
  assert.equal(traduzirStatus({ statusOk: true, emergencia: false }), "RUNNING");
  assert.equal(traduzirStatus({ statusOk: false }), "IDLE");
  assert.equal(traduzirStatus(null), "OFFLINE");
});

test("telemetria da estação no contrato 0.2.0", () => {
  const e = telemetriaEstacao("processo", { statusOk: true, emergencia: false });
  assert.equal(e.type, "machine.telemetry");
  assert.equal(e.schemaVersion, "0.2.0");
  assert.equal(e.source, "gateway");
  assert.deepEqual(e.data, {
    station: "processo", status: "RUNNING", mode: "MANUAL", emergencyActive: false, safetyInterlockOk: true, alarmCodes: [],
  });
  assert.equal(telemetriaEstacao("estoque", null).data.safetyInterlockOk, false);
});

test("telemetria do robô vem da montagem", () => {
  const r = telemetriaRobo({ garraFechada: false, robotX: 10, robotY: "x", robotZ: 30 });
  assert.deepEqual(r.data.cartesianMm, { x: 10, y: 0, z: 30 });
  assert.equal(r.data.gripper, "OPEN");
});

test("comando simulado nunca escreve no CLP", async () => {
  const clps = novosCLPs();
  await clps.estoque.conectar();
  const ctx = { unidade: "unidade1", clps, permitirEscrita: true };
  const a = await tratarComando(comando({ station: "estoque", simulation: true }), ctx);
  assert.equal(a?.data.result, "SIMULATED");
  const b = await tratarComando(comando({ station: "estoque" }), { ...ctx, permitirEscrita: false });
  assert.equal(b?.data.result, "SIMULATED");
  assert.match(b?.data.message ?? "", /PERMITIR_ESCRITA/);
  assert.deepEqual(clps.estoque.escritas, []);
});

test("comando real escreve só com escrita permitida", async () => {
  const clps = novosCLPs();
  await clps.estoque.conectar();
  const a = await tratarComando(comando({ station: "estoque", action: "STOP" }), { unidade: "unidade1", clps, permitirEscrita: true });
  assert.equal(a?.data.result, "ACCEPTED");
  assert.deepEqual(clps.estoque.escritas, [["statusOk", false]]);
});

test("EMERGENCY_STOP vai para todas as estações e reporta as que falharam", async () => {
  const clps = novosCLPs();
  await Promise.all(Object.values(clps).map((c) => c.conectar()));
  const a = await tratarComando(comando({ action: "EMERGENCY_STOP" }), { unidade: "unidade1", clps, permitirEscrita: true });
  assert.equal(a?.data.result, "REJECTED");
  assert.match(a?.data.message ?? "", /expedicao/);
  assert.deepEqual(clps.montagem.escritas, [["emergencia", true]]);
});

test("rejeita origem de outra unidade, ação desconhecida e comando sem estação", async () => {
  const ctx = { unidade: "unidade1", clps: novosCLPs(), permitirEscrita: true };
  assert.equal((await tratarComando(comando({ station: "estoque" }, "unidade2-grupo1"), ctx))?.data.result, "REJECTED");
  assert.equal((await tratarComando(comando({ station: "estoque", action: "PALLETIZE" }), ctx))?.data.result, "REJECTED");
  assert.equal((await tratarComando(comando({}), ctx))?.data.result, "REJECTED");
  assert.equal(await tratarComando({ type: "machine.telemetry" }, ctx), null);
});

// --- Integração com um broker de teste ---------------------------------------

/** @type {WebSocketServer} */
let broker;
/** @type {string} */
let brokerUrl;
before(async () => {
  broker = new WebSocketServer({ port: 0 });
  await once(broker, "listening");
  brokerUrl = `ws://127.0.0.1:${/** @type {import("node:net").AddressInfo} */ (broker.address()).port}`;
});
after(() => broker.close());

test("publica as 4 estações + robô e responde comandos pelo broker", async (t) => {
  const conexao = once(broker, "connection");
  const agente = await iniciarAgente({ brokerUrl, token: "unidade1-agente", clps: novosCLPs(), intervaloMs: 60_000, permitirEscrita: false });
  t.after(() => agente.parar());
  const [socket, req] = await conexao;
  await new Promise((r) => setTimeout(r, 100)); // espera o "open" do lado do agente
  assert.match(req.url ?? "", /token=unidade1-agente/);

  /** @type {any[]} */
  const recebidas = [];
  socket.on("message", (/** @type {Buffer} */ d) => recebidas.push(JSON.parse(d.toString())));

  await agente.ciclo();
  await new Promise((r) => setTimeout(r, 50));
  const estacoes = recebidas.filter((m) => m.type === "machine.telemetry").map((m) => [m.data.station, m.data.status]);
  assert.deepEqual(estacoes, [["estoque", "RUNNING"], ["processo", "IDLE"], ["montagem", "EMERGENCY"], ["expedicao", "OFFLINE"]]);
  assert.equal(recebidas.filter((m) => m.type === "robot.telemetry").length, 1);

  socket.send(JSON.stringify(comando({ station: "processo" })));
  const [ackRaw] = await once(socket, "message");
  const ack = JSON.parse(ackRaw.toString());
  assert.equal(ack.type, "command.ack");
  assert.equal(ack.data.result, "SIMULATED");
});

test("CLP simulado: lê só as variáveis da estação e aplica as escritas", async () => {
  const { CLPSimulado } = await import("../src/clp-simulado.js");
  const clp = new CLPSimulado("montagem", { statusOk: "x", emergencia: "x", robotX: "x", garraFechada: "x" });
  assert.equal(await clp.ler(), null);
  await clp.conectar();
  const v = await clp.ler();
  assert.deepEqual(Object.keys(v ?? {}).sort(), ["emergencia", "garraFechada", "robotX", "statusOk"]);
  assert.equal(await clp.escrever("emergencia", true), true);
  assert.equal(traduzirStatus(await clp.ler()), "EMERGENCY");
  assert.equal(await clp.escrever("motorEsteira", true), false); // variável que esta estação não tem
});
