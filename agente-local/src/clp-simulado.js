// @ts-check
// CLP simulado: substitui o CLP real quando SIMULAR=true (sem bancada). Mesma interface do LeitorCLP.
// A simulação é a do @ffe-senai/smart40, a mesma do botão "Iniciar agente" do Dev Tools.
import { SimulatedPlc } from "@ffe-senai/smart40";

/** @typedef {import("./clp.js").CLP} CLP */

/** @implements {CLP} */
export class CLPSimulado {
  /**
   * @param {string} nome
   * @param {Record<string, string>} variaveis mesmas variáveis do CLP real; só as que existem são lidas
   */
  constructor(nome, variaveis) {
    this.nome = nome;
    this.variaveis = variaveis;
    this.plc = new SimulatedPlc(Object.keys(variaveis));
  }

  get conectado() {
    return this.plc.connected;
  }

  async conectar() {
    this.plc.connect();
    console.log(`[${this.nome}] simulado`);
    return true;
  }

  async ler() {
    return this.plc.read();
  }

  /** @param {string} tag @param {unknown} valor */
  async escrever(tag, valor) {
    return this.plc.write(tag, valor);
  }

  desconectar() {
    this.plc.disconnect();
  }
}
