/**
 * Persistencia de Servipagos: estado propio, agentes, mensajes, propuestas, recibos,
 * bitácora y jtis de aprobaciones usadas. En memoria por defecto; Firestore con STORE=firestore.
 * (Los saldos y transacciones de belo viven en el belo-mock, en memoria.)
 */
import { DEFAULT_RULES, TAX_ENVELOPE } from '@servipagos/guardian';
import type { Agent, CoreState, HistoryEvent, Message, Receipt, StoredProposal } from './domain';

export interface Store {
  reset(): Promise<void>;
  getCore(): Promise<CoreState>;
  putCore(c: CoreState): Promise<void>;
  listAgents(): Promise<Agent[]>;
  getAgent(id: string): Promise<Agent | undefined>;
  putAgent(a: Agent): Promise<void>;
  listMessages(agentId: string): Promise<Message[]>;
  addMessage(m: Message): Promise<void>;
  listProposals(): Promise<StoredProposal[]>;
  getProposal(id: string): Promise<StoredProposal | undefined>;
  putProposal(p: StoredProposal): Promise<void>;
  getReceipt(id: string): Promise<Receipt | undefined>;
  putReceipt(r: Receipt): Promise<void>;
  listEvents(): Promise<HistoryEvent[]>;
  addEvent(e: HistoryEvent): Promise<void>;
  listJtis(): Promise<string[]>;
  addJti(jti: string): Promise<void>;
}

// ---------- Semilla (docs/api-contract.md, datos ficticios) ----------

export const DEMO_USER = 'camila';
export const DEMO_PERSON = 'Camila Ríos';

export function seedCore(): CoreState {
  return {
    user: DEMO_USER,
    envelopes: [
      { id: TAX_ENVELOPE, name: 'Impuestos', balanceCop: 150_000, locked: true },
      { id: 'arriendo', name: 'Arriendo', balanceCop: 300_000 },
    ],
    rules: { ...DEFAULT_RULES },
    paused: false,
    spentToday: { day: '', cop: 0 },
    usedDestinations: [],
  };
}

export function seedAgents(): Agent[] {
  return [
    { id: 'cobros', name: 'Cobros y cambio', purpose: 'cobros', emoji: '💱', lastMessageAt: null, lastMessage: null },
    { id: 'pagos', name: 'Pagos del mes', purpose: 'pagos', emoji: '🧾', lastMessageAt: null, lastMessage: null },
  ];
}

const clone = <T>(x: T): T => structuredClone(x);

export class MemoryStore implements Store {
  private core = seedCore();
  private agents = new Map<string, Agent>();
  private messages: Message[] = [];
  private proposals = new Map<string, StoredProposal>();
  private receipts = new Map<string, Receipt>();
  private events: HistoryEvent[] = [];
  private jtis = new Set<string>();

  constructor() {
    void this.reset();
  }

  async reset() {
    this.core = seedCore();
    this.agents = new Map(seedAgents().map((a) => [a.id, a]));
    this.messages = [];
    this.proposals.clear();
    this.receipts.clear();
    this.events = [];
    this.jtis.clear();
  }
  async getCore() { return clone(this.core); }
  async putCore(c: CoreState) { this.core = clone(c); }
  async listAgents() { return [...this.agents.values()].map(clone); }
  async getAgent(id: string) { const a = this.agents.get(id); return a && clone(a); }
  async putAgent(a: Agent) { this.agents.set(a.id, clone(a)); }
  async listMessages(agentId: string) { return this.messages.filter((m) => m.agentId === agentId).map(clone); }
  async addMessage(m: Message) { this.messages.push(clone(m)); }
  async listProposals() { return [...this.proposals.values()].map(clone); }
  async getProposal(id: string) { const p = this.proposals.get(id); return p && clone(p); }
  async putProposal(p: StoredProposal) { this.proposals.set(p.id, clone(p)); }
  async getReceipt(id: string) { const r = this.receipts.get(id); return r && clone(r); }
  async putReceipt(r: Receipt) { this.receipts.set(r.id, clone(r)); }
  async listEvents() { return this.events.map(clone); }
  async addEvent(e: HistoryEvent) { this.events.push(clone(e)); }
  async listJtis() { return [...this.jtis]; }
  async addJti(j: string) { this.jtis.add(j); }
}

/**
 * Firestore: `servipagos/{user}` guarda el estado propio; subcolecciones para el resto.
 * Credenciales por ADC (Cloud Run) o GOOGLE_APPLICATION_CREDENTIALS.
 */
export class FirestoreStore implements Store {
  private db!: import('@google-cloud/firestore').Firestore;
  private ready: Promise<void>;

  constructor(private user = DEMO_USER, databaseId?: string) {
    this.ready = import('@google-cloud/firestore').then(({ Firestore }) => {
      this.db = new Firestore({ ignoreUndefinedProperties: true, ...(databaseId ? { databaseId } : {}) });
    });
  }

  private async root() {
    await this.ready;
    return this.db.collection('servipagos').doc(this.user);
  }
  private async col(name: string) {
    return (await this.root()).collection(name);
  }
  private async all<T>(name: string): Promise<T[]> {
    const snap = await (await this.col(name)).get();
    return snap.docs.map((d) => d.data() as T);
  }
  private async get<T>(name: string, id: string): Promise<T | undefined> {
    const d = await (await this.col(name)).doc(id).get();
    return d.exists ? (d.data() as T) : undefined;
  }
  private async put(name: string, id: string, data: object) {
    await (await this.col(name)).doc(id).set(JSON.parse(JSON.stringify(data)));
  }

  /** Crea la semilla si el documento raíz no existe. */
  async init() {
    const root = await this.root();
    if (!(await root.get()).exists) await this.reset();
  }

  async reset() {
    const root = await this.root();
    await this.db.recursiveDelete(root);
    await root.set({ core: seedCore() });
    for (const a of seedAgents()) await this.put('agents', a.id, a);
  }
  async getCore() {
    const d = await (await this.root()).get();
    return (d.data()?.core as CoreState | undefined) ?? seedCore();
  }
  async putCore(c: CoreState) { await (await this.root()).set({ core: JSON.parse(JSON.stringify(c)) }, { merge: true }); }
  async listAgents() { return this.all<Agent>('agents'); }
  async getAgent(id: string) { return this.get<Agent>('agents', id); }
  async putAgent(a: Agent) { await this.put('agents', a.id, a); }
  async listMessages(agentId: string) {
    const snap = await (await this.col('messages')).where('agentId', '==', agentId).get();
    return snap.docs.map((d) => d.data() as Message).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }
  async addMessage(m: Message) { await this.put('messages', m.id, m); }
  async listProposals() { return this.all<StoredProposal>('proposals'); }
  async getProposal(id: string) { return this.get<StoredProposal>('proposals', id); }
  async putProposal(p: StoredProposal) { await this.put('proposals', p.id, p); }
  async getReceipt(id: string) { return this.get<Receipt>('receipts', id); }
  async putReceipt(r: Receipt) { await this.put('receipts', r.id, r); }
  async listEvents() {
    return (await this.all<HistoryEvent>('events')).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  }
  async addEvent(e: HistoryEvent) { await this.put('events', e.id, e); }
  async listJtis() { return (await (await this.col('jtis')).get()).docs.map((d) => d.id); }
  async addJti(j: string) { await (await this.col('jtis')).doc(j).set({ usedAt: new Date().toISOString() }); }
}

export async function createStore(kind = process.env.STORE): Promise<Store> {
  if (kind === 'firestore') {
    const s = new FirestoreStore(DEMO_USER, process.env.FIRESTORE_DATABASE || undefined);
    await s.init();
    return s;
  }
  return new MemoryStore();
}
