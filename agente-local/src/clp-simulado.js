// @ts-check
// CLP simulado: substitui o CLP real quando SIMULAR=true (sem bancada). Mesma interface do LeitorCLP.
// Os valores variam com o tempo e as escritas (START, STOP, RESET, EMERGENCY_STOP) mudam o estado.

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
    this.conectado = false;
    this.inicio = Date.now();
    /** @type {Record<string, unknown>} */
    this.estado = { statusOk: true, emergencia: false, motorEsteira: true, magazine: 8, garraFechada: false };
  }

  async conectar() {
    this.conectado = true;
    console.log(`[${this.nome}] simulado`);
    return true;
  }

  async ler() {
    if (!this.conectado) return null;
    const t = (Date.now() - this.inicio) / 1000;
    const e = this.estado;
    // Pausas ocasionais (AGUARDANDO) e, raramente, uma emergência que só sai com RESET.
    if (!e.emergencia && Math.random() < 0.01) e.statusOk = !e.statusOk;
    if (!e.emergencia && Math.random() < 0.001) e.emergencia = true;
    e.motorEsteira = e.statusOk === true && e.emergencia !== true;
    if (e.motorEsteira && Math.random() < 0.05) e.magazine = ((/** @type {number} */ (e.magazine) + 1) % 16);
    e.garraFechada = Math.floor(t / 3) % 2 === 1;

    /** @type {Record<string, unknown>} */
    const valores = {
      ...e,
      robotX: Math.round(400 + 150 * Math.cos(t / 2)),
      robotY: Math.round(150 * Math.sin(t / 2)),
      robotZ: Math.round(300 + 50 * Math.sin(t)),
    };
    return Object.fromEntries(Object.keys(this.variaveis).map((k) => [k, valores[k]]));
  }

  /** @param {string} tag @param {unknown} valor */
  async escrever(tag, valor) {
    if (!this.conectado || !(tag in this.variaveis)) return false;
    this.estado[tag] = valor;
    return true;
  }

  desconectar() {
    this.conectado = false;
  }
}
