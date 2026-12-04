// @ts-check
// Leitura e escrita em um CLP Siemens (S7-1200/1500) via nodes7. Uma instância por estação.
import NodeS7 from "nodes7";

/** @typedef {Record<string, unknown>} Valores */

/**
 * Interface usada pelo agente (o teste injeta um CLP falso com a mesma forma).
 * @typedef {object} CLP
 * @property {string} nome
 * @property {boolean} conectado
 * @property {() => Promise<boolean>} conectar
 * @property {() => Promise<Valores | null>} ler
 * @property {(tag: string, valor: unknown) => Promise<boolean>} escrever
 * @property {() => void} desconectar
 */

/** @implements {CLP} */
export class LeitorCLP {
  /**
   * @param {string} nome
   * @param {string} ip
   * @param {Record<string, string>} variaveis nome -> endereço (ex.: statusOk -> "DB1,X0.0")
   */
  constructor(nome, ip, variaveis) {
    this.nome = nome;
    this.ip = ip;
    this.variaveis = variaveis;
    this.conexao = new NodeS7({ silent: true });
    this.conectado = false;
  }

  /** @returns {Promise<boolean>} */
  conectar() {
    return new Promise((resolve) => {
      this.conexao.initiateConnection({ host: this.ip, port: 102, rack: 0, slot: 1 }, (err) => {
        if (err) {
          this.conectado = false;
          console.error(`[${this.nome}] falha ao conectar em ${this.ip}:`, err.message);
          return resolve(false);
        }
        this.conexao.setTranslationCB((tag) => this.variaveis[tag]);
        this.conexao.addItems(Object.keys(this.variaveis));
        this.conectado = true;
        console.log(`[${this.nome}] conectado em ${this.ip}`);
        resolve(true);
      });
    });
  }

  /** Lê todas as variáveis. Retorna null se falhar (e marca como desconectado). */
  ler() {
    if (!this.conectado) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.conexao.readAllItems((erro, valores) => {
        if (erro) {
          this.conectado = false;
          console.error(`[${this.nome}] falha na leitura`);
          return resolve(null);
        }
        resolve(valores);
      });
    });
  }

  /**
   * @param {string} tag
   * @param {unknown} valor
   * @returns {Promise<boolean>}
   */
  escrever(tag, valor) {
    if (!this.conectado) return Promise.resolve(false);
    return new Promise((resolve) => {
      this.conexao.writeItems(tag, valor, (erro) => {
        if (erro) console.error(`[${this.nome}] erro ao escrever ${tag}`);
        resolve(!erro);
      });
    });
  }

  desconectar() {
    if (this.conectado) {
      this.conexao.dropConnection();
      this.conectado = false;
    }
  }
}
