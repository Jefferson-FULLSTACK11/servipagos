# Servipagos

**Un agente de IA para freelancers que cobran en dólares digitales y pagan en pesos.** Separa lo de impuestos, cambia a pesos y le paga a tu equipo, siempre dentro de reglas que pones tú.

> Proyecto del **Hackathon 30X · Reto belo «Banca agéntica»**, equipo Club Servimax. **No es un producto oficial de belo.** Los datos del repo son 100 % ficticios.

## Cómo decide

Entre el LLM y belo hay un **guardián determinista** (`packages/guardian`), que no usa IA. El agente solo *propone*; el guardián decide:

| Veredicto | Ejemplos (perfil Equilibrado) |
|---|---|
| 🟢 **Permite** | Apartar el 15 % de cada ingreso para impuestos. Cambiar hasta $680.000. Pagarle menos de $200.000 a un contacto conocido. |
| 🟡 **Pregunta** | Pagos desde $200.000. Contactos nuevos. Precio que empeoró más de 0,5 % desde que lo viste. |
| 🔴 **Bloquea** | Más de $1.500.000 al día. Cambios con costo mayor al 2 %. Tocar el sobre de impuestos. Órdenes escondidas dentro de documentos. Cambiar reglas desde el chat. |

Cada aprobación es de **un solo uso**: queda atada al monto, el destino y el precio límite, y vence a los 10 minutos.

## belo

- El contrato real del MCP de belo (`https://b2b.belo.app/mcp`) está documentado en `docs/`.
- belo no ofrece sandbox. Por eso, en este MVP **las cotizaciones y ejecuciones van a un belo-mock fiel a ese contrato**, siempre marcadas «simulado».
- El precio USDC/COLt se lee en vivo de la API pública de belo.
- Las lecturas reales al MCP se activan con un token, solo para tools de lectura.
- El guardián corta por **nombre de tool**, porque los permisos de belo no separan cotizar de ejecutar.

## Estructura

```
apps/mobile        App Android (Expo) → APK
packages/guardian  Reglas deterministas + pruebas
packages/tokens    Tokens de diseño
services/api       Fastify: agente (Anthropic), guardián, belo-mock
docs/              Contrato de la API, diseño y QA
```

## Correr en local

```powershell
npm install
copy .env.example .env   # opcional: ANTHROPIC_API_KEY; sin clave usa un agente guionado
npm test
npm run api              # http://localhost:8080
```

La APK se descarga desde la sección **Releases** de este repositorio.
