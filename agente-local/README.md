# Agente local — bancada N2

Roda no notebook da bancada (`192.168.150.200`). Lê os quatro CLPs Siemens, publica a telemetria no broker no contrato [`@ffe-senai/smart40`](https://github.com/ffe-senai/smart40) (0.2.0) e recebe os comandos dos grupos.

Enquanto a 0.2.0 não está no npm, o `package.json` instala o smart40 direto do commit no GitHub.

```
CLPs (.10 .20 .30 .40) → agente local → broker (Render) → App Shell → módulos
```

É um processo Node separado: **não** faz parte do App Shell, que roda no navegador e não fala S7 com os CLPs.

Sem bancada, use `SIMULAR=true` (padrão do `.env.example`): o agente troca os CLPs reais por CLPs simulados e faz o papel do mock. Os valores variam sozinhos (pausas, emergência rara, robô se movendo) e os comandos mudam o estado simulado — um `STOP` no estoque deixa a estação `IDLE`.

## Rodar na bancada

```bash
cd agente-local
cp .env.example .env   # só na primeira vez; na bancada, SIMULAR=false
npm install
npm start
```

Saída esperada:

```
[estoque] conectado em 192.168.150.10
[processo] conectado em 192.168.150.20
[montagem] conectado em 192.168.150.30
[expedicao] conectado em 192.168.150.40
[agente] ciclo de 500ms iniciado (escrita no CLP desligada)
[broker] conectado
```

## Reiniciar o agente

1. `Ctrl+C` no terminal do agente.
2. `ping 192.168.150.10` (e `.20`, `.30`, `.40`): todos precisam responder.
3. `npm start` na pasta `agente-local`.
4. Confirme no log as quatro conexões de CLP e `[broker] conectado`.
5. Registre o horário e o motivo na planilha diária.

Se uma estação não conectar, verifique nesta ordem: cabo e switch, endereço IP e, no TIA Portal, *Permit access with PUT/GET communication from remote partner*. O agente tenta reconectar um CLP offline a cada 5 s e o broker com backoff (2 s, 4 s, 8 s… até 30 s), sem precisar reiniciar.

## Configuração (`.env`)

| Variável | Padrão | Uso |
|---|---|---|
| `SIMULAR` | `true` no exemplo | `true`: CLPs simulados (sem bancada). `false`: CLPs reais |
| `BROKER_URL` | — | URL do broker, sem o token |
| `TOKEN_AGENTE` | — | Token do agente (`unidade1-agente`) |
| `INTERVALO_MS` | `500` | Intervalo de leitura e publicação |
| `PERMITIR_ESCRITA` | `false` | Escrita real nos CLPs. **Só `true` na Fase 3 do protocolo NR10/NR12, com o instrutor presente**. Com `SIMULAR=true` a escrita vai sempre para a simulação |

Os IPs e os endereços das variáveis de cada CLP ficam em [`src/estacoes.js`](src/estacoes.js).

## O que é publicado

A cada ciclo, uma `machine.telemetry` por estação e, se a montagem respondeu, uma `robot.telemetry`. Todos os eventos saem com `source: "gateway"`.

| Leitura do CLP | `status` |
|---|---|
| `emergencia = true` | `EMERGENCY` |
| `statusOk = true` | `RUNNING` |
| demais casos | `IDLE` |
| CLP sem resposta | `OFFLINE` |

O CLP não fornece alguns campos do contrato, então eles saem com valor fixo até existirem variáveis para eles:

- `machine.telemetry`: `mode` é `MANUAL`, `safetyInterlockOk` é o inverso da emergência e `alarmCodes` é `[]`.
- `robot.telemetry`: só `cartesianMm` e `gripper` vêm do CLP. `jointAnglesDeg` sai zerado, `speedPercent` é `0` e `programStatus` é `UNKNOWN`.

## Comandos

O agente responde todo `command.requested` com um `command.ack`. As regras abaixo valem para os CLPs reais; com `SIMULAR=true`, a escrita sempre vai para a simulação.

| Situação | `result` |
|---|---|
| Origem não é um grupo da mesma unidade | `REJECTED` |
| Ação fora de `START`, `STOP`, `RESET`, `EMERGENCY_STOP` | `REJECTED` |
| Sem `station` (exceto `EMERGENCY_STOP`, que vale para todas) | `REJECTED` |
| `simulation: true` ou `PERMITIR_ESCRITA=false` | `SIMULATED` (nada é escrito) |
| Escrita feita | `ACCEPTED` |
| Escrita falhou em alguma estação | `REJECTED`, com as estações na mensagem |

| Ação | Escrita no CLP |
|---|---|
| `START` / `STOP` | `statusOk` = `true` / `false` |
| `RESET` | `emergencia = false` |
| `EMERGENCY_STOP` | `emergencia = true` em todas as estações |

O `EMERGENCY_STOP` por software **não substitui** o botão físico de emergência.

## Desenvolvimento

| Script | Uso |
|---|---|
| `npm test` | Testes com CLPs falsos e um broker de teste |
| `npm run check` | Tipagem (JSDoc + TypeScript) |
