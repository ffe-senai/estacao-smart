# Agente local

Lê os quatro CLPs da bancada e publica a telemetria no broker. Sem bancada, `SIMULAR=true` simula os CLPs.

```bash
cp .env.example .env
npm install
npm start
```

| Variável | Uso |
|---|---|
| `SIMULAR` | `true`: CLPs simulados. `false`: CLPs reais |
| `BROKER_URL` | URL do broker, sem o token |
| `TOKEN_AGENTE` | Token do agente |
| `PERMITIR_ESCRITA` | Escrita nos CLPs. Deixe `false` |

## Reiniciar

1. `Ctrl+C` no terminal do agente.
2. `ping 192.168.150.10` (e `.20`, `.30`, `.40`).
3. `npm start`.
4. Confirme no log os quatro CLPs e `[broker] conectado`.
5. Registre na planilha diária.
