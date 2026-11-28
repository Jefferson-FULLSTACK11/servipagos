# Tools del MCP `belo`

Fuente: definiciones cargadas con ToolSearch (consulta `belo`, tope 50) el 2026-11-28. Salieron **18 tools**.
Conexión confirmada con `belo_get_balances` (solo lectura). Las pruebas posteriores (redes y cotizaciones) están en la sección 5.

## 1. Resumen

Todos los nombres llevan el prefijo `mcp__belo__`. `*` = parámetro obligatorio.

Clases:
- **LEE**: consulta.
- **COTIZA**: no mueve plata, pero la preview devuelve un `id` de transacción que luego se confirma.
- **MUEVE**: pide ejecutar una operación irreversible, sujeta a aprobación humana.
- **ESCRIBE**: cambia estado sin mover plata.

| Nombre exacto | Qué hace | Parámetros | Efecto |
|---|---|---|---|
| `mcp__belo__belo_get_balances` | Saldo disponible por moneda, con rendimiento y lo ya ganado | ninguno | LEE |
| `mcp__belo__belo_get_transaction` | Una transacción por id con su estado; sirve para el polling | `transactionId`* string (uuid) | LEE |
| `mcp__belo__belo_list_transactions` | Historial de movimientos, del más nuevo al más viejo | `currency` string (2-16), `from` string (date-time), `to` string (date-time), `limit` integer (1-100, def. 20), `page` integer (≥1), `type` enum | LEE |
| `mcp__belo__belo_get_transfer_networks` | Redes disponibles para una moneda, con mínimo, máximo y comisión | `currency`* string | LEE |
| `mcp__belo__belo_get_deposit_addresses` | Direcciones para fondear, por moneda y red | `currency` string | LEE |
| `mcp__belo__belo_list_contacts` | Libreta de direcciones (máx. 30) | `addressType` enum, `search` string (1-100) | LEE |
| `mcp__belo__belo_get_contact` | Un contacto con todas sus cuentas | `contactId`* string (24 hex) | LEE |
| `mcp__belo__belo_list_vaults` | Bóvedas de ahorro; el servidor no puede mover plata en ellas | `currencyCode` string (1-20) | LEE |
| `mcp__belo__belo_get_vault` | Una bóveda con lo ganado | `vaultId`* string (numérico) | LEE |
| `mcp__belo__belo_get_pix_payout_price` | Precio informativo del par para pix | `brlAmount` string decimal | LEE |
| `mcp__belo__belo_find_pix_recipient` | Dueño de una llave pix; **gasta cupo de consultas** | `address`* string | LEE (con cupo) |
| `mcp__belo__belo_preview_swap` | Cotiza una conversión | `pairCode`* string (`BASE/QUOTE`), `quoteAmount`* string decimal, `quoteCurrency`* string, `type`* enum `BUY`/`SELL` | COTIZA |
| `mcp__belo__belo_preview_transfer` | Cotiza un envío on-chain, a CVU/CBU/alias o belo→belo | `address`* string, `addressType`* enum, `quoteAmount`* string decimal, `currency`* string, `quoteCurrency` string (def. `currency`) | COTIZA |
| `mcp__belo__belo_preview_pix_payout` | Cotiza un pago pix en BRL | `address`* string, `amount`* string decimal (BRL) | COTIZA |
| `mcp__belo__belo_confirm_swap` | Ejecuta la conversión cotizada | `transactionId`* string (uuid), `waitForApproval` boolean | **MUEVE** |
| `mcp__belo__belo_confirm_transfer` | Envía los fondos | `transactionId`* string (uuid), `waitForApproval` boolean | **MUEVE** |
| `mcp__belo__belo_confirm_pix_payout` | Envía el pago pix | `transactionId`* string (uuid), `waitForApproval` boolean | **MUEVE** |
| `mcp__belo__belo_accept_pix_payout_terms` | Registra la aceptación legal de los términos de pix | `acceptedTerms`* boolean (`const: true`), `requestId` string, `waitForApproval` boolean | ESCRIBE (legal, no mueve plata) |

Permisos que citan las descripciones: `account:read`, `transactions:read`, `transfers:read`, `transfers:initiate`, `swaps:execute`, `pix:read`, `pix:write`, `contacts:read`, `deposits:read`, `vaults:read`. Las previews de swap, transferencia y pix piden el mismo permiso de escritura que su confirm (`swaps:execute`, `transfers:initiate`, `pix:write`), así que con scopes no se puede dejar "cotizar sí, ejecutar no". Ese corte lo tiene que hacer el guardián por nombre de tool.

## 2. Forma de la respuesta de `belo_get_balances`

Solo la forma. Los `<...>` son marcadores.

```
{
  "data": [
    {
      "currencyCode": "<string>",
      "name": "<string>",
      "type": "crypto" | "stablecoin" | "fiat_token",
      "decimals": <int>,
      "available": "<string decimal, con `decimals` cifras>",
      "earned": { "total": "<string>", "today": "<string>", "month": "<string>" },
      "yield": {                      // la descripción dice que puede faltar
        "rate": "<string %>",
        "extraYield": "<string %>",   // solo con campaña activa
        "totalYield": "<string %>"    // solo con campaña activa
      }
    }
  ]
}
```

Códigos de moneda que devolvió (catálogo): `BTC`, `ETH`, `USDT`, `USDC`, `SOL`, `BRAt`, `ARGt`, `MEXt`, `CHLt`, `COLt` (peso colombiano, `decimals: 0`), `BOLt`, `PERt`.

## 3. Cómo se aprueban las operaciones (según las descripciones)

1. **Preview**: solo cotiza. Devuelve `id`, montos y `expiresAt`. Transferencia y pix devuelven además `fee`, `exchangeRate` y `debits` (de qué saldos sale la plata); pix agrega `recipientName` y `brlAmount`. El swap, según su descripción, devuelve `price` y los dos montos; no menciona `fee` ni `debits`.
2. **Mostrar la cotización y obtener un sí explícito** a esa cotización exacta. Una aprobación anterior no cubre una cotización nueva.
3. **Confirm** (con el `id`): esa llamada no ejecuta nada por sí sola; belo le pide aprobación a la persona. Hay dos caminos:
   - **Cuenta propia**: responde `awaiting_approval` con `approvalExpiresAt`. La persona aprueba o rechaza en la **app de belo** (le llega una notificación). No se vuelve a llamar el confirm; se hace polling con `belo_get_transaction`.
   - **Los demás casos**: responde con un **link** de belo, donde la persona revisa la operación con **precio recalculado** y confirma o rechaza. El agente entrega el link (nunca lo abre) y vuelve a llamar la misma tool con el mismo `transactionId` y `waitForApproval: true`; si sigue pendiente, repite.
   - Además, si el cliente puede mostrar un prompt, el servidor pide confirmación ahí; un rechazo vuelve como error sin enviar nada.
4. **Estado final**: `awaiting_approval` → `pending` → `success` | `failed`. `approval.status`: `awaiting`, `approved`, `rejected`, `expired`; las dos últimas son `failed` y no ejecutaron nada. Tras un timeout no se reintenta a ciegas: se lee `belo_get_transaction`. Repetir un confirm es seguro (idempotencia derivada del id), pero devuelve la respuesta original.
5. `accept_pix_payout_terms` usa el link y `requestId` (no `transactionId`). Una llamada sin ese `requestId`, o con otro, crea una solicitud **nueva**.

**Código por correo:** ninguna descripción de las 18 tools, ni la parte visible de las instrucciones del servidor, lo menciona. Puede ser un paso de la página del link o del login, pero no está verificado. No darlo por parte del contrato.

## 4. Lo que afecta el diseño del guardián y del demo

- **No hay tool para pagar en COP a un banco colombiano.** `belo_preview_transfer` cubre on-chain, CVU/CBU/ALIAS/QR (pesos argentinos) y belo→belo (BELOTAG, EMAIL, USER, DEPAY_QR); pix va aparte. `BREB` existe como tipo de contacto, pero `belo_list_contacts` dice que no se puede pagar por este servidor.
- `COLt` existe en los saldos y se puede enviar belo→belo, por `BASE` y por `ARBITRUM_ONE`. **Sin confirmar:** que `belo_preview_swap` cotice `USDC/COLt` o `USDT/COLt` (ver 5.2).
- No hay tools para mover bóvedas ni para cobrar con links de belo pay. Las instrucciones del servidor hablan de tarjetas (crear, congelar), pero ninguna tool de tarjetas apareció en esta conexión. Esas instrucciones llegaron truncadas.
- Los montos son strings decimales; no convertirlos a float.
- El guardián debe tratar los tres `confirm_*` y `accept_pix_payout_terms` como las únicas acciones sensibles de escritura. En la ruta del link belo recotiza, así que el monto o precio final puede diferir de la preview evaluada: verificar después con `belo_get_transaction`.
- `contacts` es una libreta, no una lista de destinos verificados: no sirve sola como lista blanca.

## 5. Pruebas 28-nov

Solo lecturas y previews. No se llamó ningún `confirm_*` ni `accept_*`, y no se cotizó ninguna transferencia.

### 5.1 Redes (`belo_get_transfer_networks`)

Montos y comisión como los devolvió belo, en la moneda consultada (la respuesta no trae otra unidad). `—` = belo devolvió string vacío. Ninguna red de las tres monedas trajo máximo.

| `addressType` | USDC mín / comisión | USDT mín / comisión | COLt mín / comisión |
|---|---|---|---|
| `BELOTAG` | — / 0 | — / 0 | — / 0 |
| `ETHEREUM` | 5 / 1 | 5 / 1 | no listada |
| `TRON` | no listada | 5 / 2 | no listada |
| `OPTIMISM` | 3 / 1 (**`available: false`**) | 3 / 1 | no listada |
| `POLYGON` | 1.000771 / 1.0007716900463362795 | 1 / 1 | no listada |
| `ARBITRUM_ONE` | 3 / 1 | 3 / 1 | 3519 / 0 |
| `BSC` | 3 / 1 | 5 / 1 | no listada |
| `SOLANA` | 3 / 1 | 5 / 1 | no listada |
| `BASE` | 5 / 1 | no listada | 3519 / 0 |
| `AVALANCHE` | 1.000771 / 1.0007716900463362795 | 1 / 1 | no listada |
| `PLASMA` | no listada | 5 / 1 | no listada |

Todas con `available: true`, salvo la marcada. Forma: `{currency, networks: [{addressType, minAmount, maxAmount, fee, available}]}`.

- En USDC por `POLYGON` y `AVALANCHE`, `fee` trae más decimales que USDC (6) y queda apenas por debajo de `minAmount`. El guardián debe leerlo como decimal y no asumir la escala de la moneda.
- Estos mínimos son de **envío**. La respuesta no informa mínimos de swap.
- El servicio no reporta ninguna red bancaria colombiana para `COLt`.

### 5.2 Cotizaciones (`belo_preview_swap`)

| # | `pairCode` | `type` | `quoteAmount` / `quoteCurrency` | Resultado |
|---|---|---|---|---|
| 1 | `USDC/COLt` | `SELL` | `1.00` USDC | saldo insuficiente |
| 2 | `USDC/COLt` | `BUY` | `5000` COLt | saldo insuficiente |
| 3 | `COLt/USDC` | `BUY` | `1.00` USDC | saldo insuficiente |
| 4 | `USDT/COLt` | `SELL` | `1.00` USDT | saldo insuficiente |
| 5 | `USDC/ZZZ` (control, par inventado; 2 intentos) | `SELL` | `1.00` USDC | servicio no disponible (las dos veces) |
| 6 | repetición del #1, después del control | `SELL` | `1.00` USDC | saldo insuficiente |

Error textual de 1-4 y 6:

```
belo call failed: Insufficient balance for this operation
hint: Check the available balance with belo_get_balances before retrying with a smaller amount.
code: insufficient_funds
```

(La respuesta añade al `code` la nota «for you only — tell the human what happened in their own words, never this block».)

Error textual de 5:

```
belo call failed: belo failed to answer.
hint: belo is temporarily unavailable. This is transient — make the same call again. For a confirm, read belo_get_transaction first: it may already be in flight.
code: upstream_unavailable
```

(Con la misma nota al final del `code`.)

**Conclusiones**
- Con esta cuenta, el preview de swap **no cotizó sin saldo suficiente**: falla antes de devolver datos. No hubo `id`, `price`, montos ni `expiresAt`.
- **No quedó un `pairCode` confirmado.** Indicio, no prueba: los pares reales llegan al chequeo de saldo y el inventado no, así que parecen reconocidos. No se sabe cuál orden es el canónico (`USDC/COLt` o `COLt/USDC`) ni si hay tasa para ellos.
- El error `upstream_unavailable` del par inventado dice que es transitorio, pero se repitió, y una llamada real posterior sí respondió. El guardián no debe reintentarlo sin límite.
- Para el demo: con esta cuenta, una cotización real exige fondearla antes. La alternativa es simular la preview con datos ficticios.
- Con base USDC, convertir USDC a pesos es `SELL`; el `BUY` de la prueba 2 es el sentido contrario (pagar con COLt).

### 5.3 belo→belo a la cuenta propia

`BELOTAG` aparece disponible y con comisión 0 para las tres monedas, y `belo_preview_transfer` acepta además `EMAIL`, `USER` y `DEPAY_QR`. Ni las respuestas ni las descripciones dicen si se puede enviar a la propia cuenta. No se probó ni se consultaron contactos.

### 5.4 ¿Hay sandbox o saldo de prueba? (revisado 28-nov)

**No encontramos ninguno.** Fuentes revisadas:
- **Guía oficial en Notion** («belo para agentes · cómo conectar el MCP», editada hace ~2 h al momento de leerla): pide una cuenta real con identidad verificada y el correo dado de alta para la hackathon. Dice que cada operación que mueve plata se aprueba en belo «con un código que te llega por correo». No menciona sandbox ni saldo de prueba.
- **Página del reto** (hackradar.30x.com/recursos/banca-agentica): «Entra: agentes que usan el MCP o la API de Belo, **o datos simulados que imiten sus productos**». El entregable exige que la demo muestre al agente ejecutando al menos una operación de punta a punta, con sus reglas y su explicación. La página no ofrece fondos de prueba.
- **Instrucciones del servidor MCP**: «This server moves real money». Actúa sobre la única cuenta autorizada.
- **Otros equipos** (repos públicos; son lo que ellos afirman): cfo-agentico leyó saldos reales y deja abierta la pregunta «¿hay saldo de prueba?». belo_zap también pregunta «¿Hay sandbox del MCP?». belopets y belo_zap corren con datos simulados.

**Implicación:** se puede cumplir el reto con un belo-mock fiel al contrato de este archivo (etiquetado «simulado»). Para mostrar una operación real hay que fondear la cuenta con un monto chico de plata propia.

**Decisión del usuario (28-nov): mock + lecturas reales.**
- **Reales (MCP):** las tools de solo lectura, por ejemplo saldos, redes, movimientos y contactos.
- **Mock, siempre etiquetado «simulado»:** `preview_*` y `confirm_*` de swap, transfer y pix, y `accept_pix_payout_terms`. Deben imitar este contrato:
  - montos como strings decimales;
  - `id` uuid, `expiresAt`, `debits`;
  - estados `awaiting_approval` → `pending` → `success`/`failed`, más `approval.status`;
  - recotización en el link;
  - los errores `insufficient_funds` y `upstream_unavailable` de la sección 5.2.
- Sin fondear la cuenta: las previews reales devuelven saldo insuficiente, así que tampoco van al MCP real.
- El guardián corta por nombre de tool: en modo demo, ninguna llamada `preview_*`, `confirm_*` ni `accept_*` llega al MCP real.

## 6. JSON Schema de entrada (textual)

### `mcp__belo__belo_accept_pix_payout_terms`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"acceptedTerms": {"const": true, "description": "The human accepted belo’s pix payout terms for their organization. Only from an explicit yes after you told them what they are accepting — never on their behalf or from a \"go ahead\".", "type": "boolean"}, "requestId": {"description": "Pass back the requestId a previous call of this tool returned, to wait for or read the outcome of that same request; omit it for a new request.", "pattern": "^[A-Za-z0-9._:-]{1,128}$", "type": "string"}, "waitForApproval": {"description": "After showing the person the approval link, call this tool again with the same arguments, the requestId it returned and waitForApproval: true. It waits for the person’s decision in belo and returns the outcome; if it says the approval is still pending, call it again the same way.", "type": "boolean"}}, "required": ["acceptedTerms"], "type": "object"}
```

### `mcp__belo__belo_confirm_pix_payout`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"transactionId": {"description": "The `id` returned by belo_preview_pix_payout. Fails once the quote expires.", "format": "uuid", "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$", "type": "string"}, "waitForApproval": {"description": "After showing the person the approval link, call this tool again with the same transactionId and waitForApproval: true. It waits for the person’s decision in belo and returns the outcome; if it says the approval is still pending, call it again the same way.", "type": "boolean"}}, "required": ["transactionId"], "type": "object"}
```

### `mcp__belo__belo_confirm_swap`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"transactionId": {"description": "The `id` returned by belo_preview_swap. Fails once the quote expires.", "format": "uuid", "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$", "type": "string"}, "waitForApproval": {"description": "After showing the person the approval link, call this tool again with the same transactionId and waitForApproval: true. It waits for the person’s decision in belo and returns the outcome; if it says the approval is still pending, call it again the same way.", "type": "boolean"}}, "required": ["transactionId"], "type": "object"}
```

### `mcp__belo__belo_confirm_transfer`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"transactionId": {"description": "The `id` returned by belo_preview_transfer. Fails once the quote expires.", "format": "uuid", "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$", "type": "string"}, "waitForApproval": {"description": "After showing the person the approval link, call this tool again with the same transactionId and waitForApproval: true. It waits for the person’s decision in belo and returns the outcome; if it says the approval is still pending, call it again the same way.", "type": "boolean"}}, "required": ["transactionId"], "type": "object"}
```

### `mcp__belo__belo_get_transaction`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"transactionId": {"description": "Transaction id (UUID) returned by a preview/confirm.", "format": "uuid", "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$", "type": "string"}}, "required": ["transactionId"], "type": "object"}
```

### `mcp__belo__belo_get_transfer_networks`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"currency": {"description": "Currency to send, e.g. \"USDT\" or \"BTC\". Argentine pesos are \"ARGt\".", "minLength": 1, "type": "string"}}, "required": ["currency"], "type": "object"}
```

### `mcp__belo__belo_list_transactions`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"currency": {"description": "Only movements in this currency (public code, e.g. USDT).", "maxLength": 16, "minLength": 2, "type": "string"}, "from": {"description": "Only movements created at or after this instant (ISO-8601).", "format": "date-time", "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$", "type": "string"}, "limit": {"description": "Page size, 1-100. Defaults to 20.", "maximum": 100, "minimum": 1, "type": "integer"}, "page": {"description": "1-indexed page number. Defaults to 1.", "maximum": 9007199254740991, "minimum": 1, "type": "integer"}, "to": {"description": "Only movements created at or before this instant (ISO-8601).", "format": "date-time", "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$", "type": "string"}, "type": {"description": "Filter by transaction type.", "enum": ["deposit", "withdrawal", "swap", "transfer", "pix_payout"], "type": "string"}}, "type": "object"}
```

### `mcp__belo__belo_preview_pix_payout`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"address": {"description": "Pix key: CPF, CNPJ, email, phone, random key (EVP) or an EMV \"copia e cola\" QR code.", "minLength": 1, "type": "string"}, "amount": {"description": "Amount in BRL, e.g. \"100.00\". For an EMV QR code that carries its own amount, pass that amount.", "pattern": "^\\d+(\\.\\d+)?$", "type": "string"}}, "required": ["address", "amount"], "type": "object"}
```

### `mcp__belo__belo_preview_transfer`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"address": {"description": "Destination address, belotag, email, CVU/CBU/alias or QR payload for the rail.", "minLength": 1, "type": "string"}, "addressType": {"description": "The rail the address belongs to. On-chain: BITCOIN, ETHEREUM, TRON, POLYGON, BASE, ARBITRUM_ONE, BSC, SOLANA, OPTIMISM, PLASMA, STELLAR, AVALANCHE, BITCOIN_LIGHTNING. Argentine peso cash-out, in ARGt: CVU, CBU, ALIAS, QR. Internal belo→belo (0 fee, instant): BELOTAG, EMAIL, USER, DEPAY_QR.", "enum": ["BITCOIN", "BITCOIN_LIGHTNING", "ETHEREUM", "TRON", "POLYGON", "OPTIMISM", "ARBITRUM_ONE", "BSC", "SOLANA", "PLASMA", "BASE", "STELLAR", "AVALANCHE", "CVU", "CBU", "ALIAS", "QR", "BELOTAG", "EMAIL", "USER", "DEPAY_QR"], "type": "string"}, "currency": {"description": "Currency being sent, e.g. \"USDT\". Argentine pesos are \"ARGt\".", "minLength": 1, "type": "string"}, "quoteAmount": {"description": "Amount denominated in quoteCurrency, e.g. \"100.00\".", "pattern": "^\\d+(\\.\\d+)?$", "type": "string"}, "quoteCurrency": {"description": "Currency the amount is denominated in. Defaults to `currency`.", "minLength": 1, "type": "string"}}, "required": ["address", "addressType", "quoteAmount", "currency"], "type": "object"}
```

### `mcp__belo__belo_find_pix_recipient`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"address": {"description": "Pix key: CPF, CNPJ, email, phone, random key (EVP) or an EMV \"copia e cola\" QR code.", "minLength": 1, "type": "string"}}, "required": ["address"], "type": "object"}
```

### `mcp__belo__belo_get_balances`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {}, "type": "object"}
```

### `mcp__belo__belo_get_contact`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"contactId": {"description": "Contact id as belo_list_contacts returns it in the `id` field.", "pattern": "^[0-9a-fA-F]{24}$", "type": "string"}}, "required": ["contactId"], "type": "object"}
```

### `mcp__belo__belo_get_deposit_addresses`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"currency": {"description": "Filter to a single currency code, e.g. \"USDT\". Omit to return every address.", "minLength": 1, "type": "string"}}, "type": "object"}
```

### `mcp__belo__belo_get_pix_payout_price`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"brlAmount": {"description": "Amount in BRL to price, e.g. \"500.00\". Defaults to belo’s reference amount.", "pattern": "^\\d+(\\.\\d+)?$", "type": "string"}}, "type": "object"}
```

### `mcp__belo__belo_get_vault`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"vaultId": {"description": "Vault id as belo_list_vaults returns it in the `id` field, e.g. \"1295\".", "pattern": "^[1-9]\\d{0,18}$", "type": "string"}}, "required": ["vaultId"], "type": "object"}
```

### `mcp__belo__belo_list_contacts`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"addressType": {"description": "Only contacts with at least one address of this type, e.g. CBU or PIX.", "enum": ["BELOTAG", "CBU", "CVU", "ALIAS", "CBU_USD", "ALIAS_USD", "BANK_ACCOUNT", "PIX", "BREB", "ACH", "SEPA", "INTERNATIONAL_ACCOUNT", "BITCOIN", "BITCOIN_P2PKH", "BITCOIN_P2SH", "BITCOIN_BECH32", "BITCOIN_LIGHTNING", "ETHEREUM", "ETHEREUM_ENS", "TRON", "POLYGON", "OPTIMISM", "ARBITRUM_ONE", "BSC", "STELLAR", "SOLANA", "BASE", "AVALANCHE", "PLASMA"], "type": "string"}, "search": {"description": "Part of the contact name or nickname, e.g. \"santi\".", "maxLength": 100, "minLength": 1, "type": "string"}}, "type": "object"}
```

### `mcp__belo__belo_list_vaults`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"currencyCode": {"description": "Only vaults in this currency, as belo_list_vaults reports it, e.g. \"ARS\".", "maxLength": 20, "minLength": 1, "type": "string"}}, "type": "object"}
```

### `mcp__belo__belo_preview_swap`

```json
{"$schema": "https://json-schema.org/draft/2020-12/schema", "properties": {"pairCode": {"description": "Trading pair, e.g. \"USDT/ARGt\". Argentine pesos are ARGt.", "pattern": "^[^/]+\\/[^/]+$", "type": "string"}, "quoteAmount": {"description": "Amount denominated in quoteCurrency, e.g. \"100.00\".", "pattern": "^\\d+(\\.\\d+)?$", "type": "string"}, "quoteCurrency": {"description": "Currency the amount is denominated in, e.g. \"USDT\".", "minLength": 1, "type": "string"}, "type": {"description": "BUY or SELL, relative to the pair's base currency.", "enum": ["BUY", "SELL"], "type": "string"}}, "required": ["pairCode", "quoteAmount", "quoteCurrency", "type"], "type": "object"}
```
