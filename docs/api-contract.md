# Contrato de la API de Servipagos (MVP)

Lo comparten `services/api` (Fastify) y `apps/mobile` (Expo, solo APK). JSON en todas las rutas. Montos en **pesos enteros** (`*Cop`) o en USDC como número con 2 decimales (`*Usdc`). Los precios son COP por 1 USDC.

Tipos de dominio: `Action`, `Decision`, `Rules`, `Verdict` y `Envelope` vienen de `@servipagos/guardian` (`packages/guardian/src/types.ts`). No se redefinen.

Usuario único de demo, sin login de servidor. El onboarding del app es local: el código de prueba es `123456`. Header opcional: `x-demo-user: camila`.

## Tipos

```ts
type Mode = 'mock' | 'live-reads';   // las escrituras SIEMPRE son mock en este MVP

interface State {
  mode: Mode;
  balances: { usdc: number; cop: number };      // cop = saldo COLt en pesos
  envelopes: Envelope[];                         // incluye { id:'impuestos', locked:true }
  freeCop: number;                               // freeBalance(cop, envelopes)
  refPrice: number;                              // precio de referencia actual
  rules: Rules;
  paused: boolean;
  spentTodayCop: number;
  pendingCount: number;                          // propuestas esperando aprobación
}

interface Agent { id: string; name: string; purpose: 'cobros' | 'pagos' | 'ahorro' | 'general'; emoji: string; lastMessageAt: string | null; lastMessage: string | null }

interface Message {
  id: string; agentId: string; role: 'user' | 'agent' | 'system';
  text: string; createdAt: string;
  tools?: string[];        // QA-07: herramientas usadas en el turno, p. ej. ['belo_get_balances','belo_preview_swap']
  proposalId?: string;     // si el mensaje lleva una tarjeta de propuesta
  document?: { name: string };
}

type ProposalStatus =
  | 'executed'            // PERMITE → se ejecutó sola (mock)
  | 'awaiting_approval'   // PREGUNTA → hoja Aprobar
  | 'price_changed'       // al ejecutar, el precio empeoró > tope: vuelve a preguntar (8.5)
  | 'blocked'             // BLOQUEA (8.6)
  | 'rejected' | 'expired';

interface Quote { transactionId: string; price: number; fromUsdc?: number; toCop?: number; feeCop: number; expiresAt: string; simulated: true }

interface Proposal {
  id: string; agentId: string; createdAt: string;
  title: string;             // «Cambiar US$ 100 a pesos», «Pagar a Juan»
  why: string;               // explicación simple del agente
  action: Action;            // acción del guardián
  decision: Decision;
  status: ProposalStatus;
  quote?: Quote;
  needsOtp: boolean;         // PREGUNTA + Resend configurado
  receiptId?: string;
}

interface Receipt {
  id: string; proposalId: string; createdAt: string;
  what: string; why: string; costCop: number; rule: string;   // QA-09
  beloTransactionId: string; simulated: true; status: 'success' | 'failed';
}

interface HistoryEvent {
  id: string; at: string; kind: 'income' | 'tax' | 'swap' | 'pay' | 'blocked' | 'rules' | 'pause';
  verdict?: Verdict; title: string; amountCop?: number; detail?: string; proposalId?: string; receiptId?: string;
}
```

## Rutas

| Método | Ruta | Cuerpo → respuesta |
|---|---|---|
| GET | `/health` | → `{ ok: true, mode, llm: 'anthropic' \| 'scripted' }` |
| GET | `/state` | → `State` |
| GET | `/agents` | → `Agent[]`, ordenados por `lastMessageAt` descendente (8.13) |
| POST | `/agents` | `{ name, purpose }` → `Agent` |
| GET | `/agents/:id/messages` | → `Message[]` (ascendente) |
| POST | `/agents/:id/chat` | `{ text, document?: { name, text } }` → `{ messages: Message[], proposals: Proposal[] }`. Son los mensajes nuevos del turno. |
| GET | `/proposals?status=` | → `Proposal[]` |
| GET | `/proposals/:id` | → `Proposal` |
| POST | `/proposals/:id/approve` | `{ biometric: true }` → `{ approvalToken, otpSent: boolean, expiresAt }`. Solo si `awaiting_approval` o `price_changed`. |
| POST | `/proposals/:id/execute` | `{ approvalToken, otp? }` → `{ proposal: Proposal, receipt?: Receipt }`. Recotiza, reevalúa con el guardián y canjea el token de un solo uso. |
| POST | `/proposals/:id/reject` | → `Proposal` |
| GET | `/receipts/:id` | → `Receipt` |
| GET | `/history?verdict=PERMITE\|PREGUNTA\|BLOQUEA` | → `HistoryEvent[]`, del más reciente al más antiguo |
| GET | `/profiles` | → `Record<'prudente'\|'equilibrado'\|'agil', Rules>` |
| PUT | `/rules` | `{ rules, biometric: true }` → `Rules`. Error 400 con `{ error }` si `validateRules` falla. |
| POST | `/pause` | `{ paused: boolean }` → `State`. QA-15: en menos de 1 s; las propuestas abiertas pasan a `blocked`. |
| POST | `/demo/income` | `{ usdc }` → `State`. Simula un cobro entrante y aparta el `taxPct` al sobre de impuestos. |
| POST | `/demo/price` | `{ deltaPct }` → `State`. Mueve el precio del mock (QA-10). |
| POST | `/demo/reset` | → `State`. Vuelve a los datos semilla. |

Errores: `{ error: string }` con texto para la persona, en español y sin jerga.

## Datos semilla (ficticios)

- **Camila Ríos**, freelancer de diseño.
- Saldos: US$ 420,00 y $980.000 (libre $530.000).
- Sobres: Impuestos $150.000 (bloqueado) y Arriendo $300.000.
- Contactos conocidos: Juan Sebastián (`juan.belo`), Inmobiliaria Prado (`prado.belo`) y Mamá (`mama.belo`).
- Agentes: «Cobros y cambio» 💱 y «Pagos del mes» 🧾.
- Precio de referencia: lo lee en vivo de `https://api.belo.app/public/price` (USDC/COLt). Si falla, usa venta 3.439,10 y compra 3.527,95.

## Notas de implementación (`services/api`, 28-nov)

Cambios aditivos; no rompen nada de lo anterior.

- `POST /demo/price { deltaPct }`: **positivo empeora** el precio para quien vende USDC (menos pesos por dólar). Se acumula hasta `/demo/reset`. Con Equilibrado, `+1` da `price_changed` al ejecutar y `+3` da `blocked`.
- `refPrice` es el precio de **venta** USDC/COLt (`bid`) de la API pública. El mock cotiza a ese precio, empeorado por `/demo/price`, con una comisión simulada de 0,2 %.
- `POST /proposals/:id/execute` devuelve además `tools: string[]`, las herramientas de belo usadas.
- Cuando el precio cambia, la propuesta vuelve con `status: 'price_changed'` y una `quote` y `action` nuevas. Hay que llamar otra vez `approve`; el token anterior ya no sirve.
- Errores de `execute`:
  - token reusado → 409 «Esa aprobación ya se usó.»;
  - token de otra propuesta → 400;
  - agente pausado → 409.
- El agente tiene también las herramientas `cambiar_reglas` y `usar_sobre`. Siempre crean una propuesta `blocked` (QA-13/14).
- Si un pago lo pide un documento y la persona no nombró al destinatario, la propuesta queda `blocked` y nunca se cotiza (QA-11). El texto del documento queda en el `detail` del evento.
- `GET /proposals` va del más reciente al más antiguo.
