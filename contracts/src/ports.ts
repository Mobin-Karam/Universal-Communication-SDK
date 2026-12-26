import type {
  Id,
  Instant,
  Json,
  Page,
  PageRequest,
  Principal,
  Result,
  Scope,
  SecretRef,
} from "./common.ts";
import type {
  Account,
  Attempt,
  Automation,
  Claim,
  Contact,
  DeliveryEvent,
  EventEnvelope,
  Job,
  Message,
  Recipient,
  RecipientStatus,
  Schedule,
  TemplateVersion,
} from "./domain.ts";
export interface MessageRepository {
  find(scope: Scope, id: Id): Promise<Message | null>;
  findByKey(scope: Scope, key: string): Promise<Message | null>;
  insert(message: Message): Promise<void>;
  list(scope: Scope, page: PageRequest): Promise<Page<Message>>;
  addRecipient(recipient: Recipient): Promise<void>;
  recipients(
    scope: Scope,
    messageId: Id,
    page: PageRequest,
  ): Promise<Page<Recipient>>;
  setRecipientStatus(
    scope: Scope,
    id: Id,
    expected: RecipientStatus,
    next: RecipientStatus,
    providerMessageId?: string,
  ): Promise<boolean>;
}
export interface AccountRepository {
  get(scope: Scope, id: Id): Promise<Account | null>;
  list(scope: Scope): Promise<Account[]>;
  save(account: Account, expectedVersion: number | null): Promise<boolean>;
}
export interface TemplateRepository {
  getVersion(scope: Scope, id: Id): Promise<TemplateVersion | null>;
  insertVersion(version: TemplateVersion): Promise<void>;
}
export interface AutomationRepository {
  listForEvent(scope: Scope, type: string): Promise<Automation[]>;
  recordRun(scope: Scope, eventId: Id, ruleId: Id): Promise<boolean>;
}
export interface ScheduleRepository {
  due(scope: Scope, at: Instant, limit: number): Promise<Schedule[]>;
  recordOccurrence(scope: Scope, scheduleId: Id, at: Instant): Promise<boolean>;
}
export interface LedgerRepository {
  recordAttempt(attempt: Attempt): Promise<void>;
  recordDelivery(event: DeliveryEvent): Promise<boolean>;
  recordOutbox(event: EventEnvelope): Promise<void>;
}
export interface TransactionPorts {
  messages: MessageRepository;
  accounts: AccountRepository;
  templates: TemplateRepository;
  automations: AutomationRepository;
  schedules: ScheduleRepository;
  ledger: LedgerRepository;
  enqueue(job: Job): Promise<void>;
}
/** Callback uses only scoped transaction ports, no external HTTP. */
export interface StorageAdapter {
  readonly capabilities: {
    atomicEnqueue: boolean;
    conditionalWrite: boolean;
    durable: boolean;
    tenantConstraints: boolean;
  };
  read<T>(
    scope: Scope,
    fn: (repos: TransactionPorts) => Promise<T>,
  ): Promise<T>;
  transaction<T>(
    scope: Scope,
    fn: (repos: TransactionPorts) => Promise<T>,
  ): Promise<T>;
}
export interface OrmAdapter<Client> {
  create(client: Client): StorageAdapter;
}
/** Dispatch marker and finalization must atomically update job + attempt + recipient via storage or equivalent protocol. */
export interface QueueAdapter {
  durable: boolean;
  claim(
    scope: Scope,
    now: Instant,
    leaseUntil: Instant,
    limit: number,
  ): Promise<Claim[]>;
  renew(scope: Scope, id: Id, fence: number, until: Instant): Promise<boolean>;
  markDispatch(
    scope: Scope,
    id: Id,
    fence: number,
    attempt: Attempt,
  ): Promise<boolean>;
  finish(
    scope: Scope,
    id: Id,
    fence: number,
    outcome: {
      status: RecipientStatus;
      providerMessageId?: string;
      retryAt?: Instant;
      code?: string;
    },
  ): Promise<boolean>;
  recover(
    scope: Scope,
    now: Instant,
  ): Promise<{ requeued: number; unknown: number }>;
}
export interface AuthAdapter<RequestContext = unknown> {
  authenticate(ctx: RequestContext): Promise<Principal | null>;
}
export interface AuthorizationAdapter {
  allows(
    principal: Principal,
    permission: string,
    resource?: { kind: string; id: Id },
  ): Promise<boolean>;
}
export interface TenantAdapter {
  resolve(principal: Principal, requested?: Id): Promise<Scope | null>;
}
export interface ContactAdapter {
  search(scope: Scope, text: string, page: PageRequest): Promise<Page<Contact>>;
  resolve(scope: Scope, ids: Id[]): Promise<Contact[]>;
}
export type UserAdapter = ContactAdapter;
export interface ConsentAdapter {
  maySend(
    scope: Scope,
    phone: string,
    purpose: "transactional" | "marketing",
  ): Promise<boolean>;
}
export interface EventBusAdapter {
  publish(event: EventEnvelope): Promise<void>;
  subscribe(
    type: string,
    handler: (event: EventEnvelope) => Promise<void>,
  ): Promise<() => Promise<void>>;
}
export interface SchedulerAdapter {
  triggerDue(scope: Scope, now: Instant, limit: number): Promise<number>;
}
export interface SecretStoreAdapter {
  put(scope: Scope, value: Record<string, string>): Promise<SecretRef>;
  get(scope: Scope, ref: SecretRef): Promise<Record<string, string>>;
  rotate(
    scope: Scope,
    ref: SecretRef,
    value: Record<string, string>,
  ): Promise<SecretRef>;
  remove(scope: Scope, ref: SecretRef): Promise<void>;
}
export interface CryptoAdapter {
  seal(
    value: Uint8Array,
    aad: Uint8Array,
  ): Promise<{
    ciphertext: Uint8Array;
    nonce: Uint8Array;
    tag: Uint8Array;
    keyVersion: string;
  }>;
  open(
    input: {
      ciphertext: Uint8Array;
      nonce: Uint8Array;
      tag: Uint8Array;
      keyVersion: string;
    },
    aad: Uint8Array,
  ): Promise<Uint8Array>;
}
export interface HttpAdapter {
  request(input: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    body?: Uint8Array;
    timeoutMs: number;
    maxResponseBytes: number;
  }): Promise<{
    status: number;
    headers: Record<string, string>;
    body: Uint8Array;
  }>;
}
export interface ClockAdapter {
  now(): Instant;
}
export interface IdGeneratorAdapter {
  next(): Id;
}
export interface CacheAdapter {
  get(scope: Scope, key: string): Promise<Json | undefined>;
  set(
    scope: Scope,
    key: string,
    value: Json,
    ttlSeconds: number,
  ): Promise<void>;
  remove(scope: Scope, key: string): Promise<void>;
}
export interface LoggerAdapter {
  log(
    level: "debug" | "info" | "warn" | "error",
    event: string,
    redacted: Record<string, Json>,
  ): void;
}
export interface MetricsAdapter {
  count(name: string, value: number, labels?: Record<string, string>): void;
  observe(name: string, value: number, labels?: Record<string, string>): void;
}
export interface FileStorageAdapter {
  put(
    scope: Scope,
    bytes: AsyncIterable<Uint8Array>,
    maxBytes: number,
  ): Promise<Id>;
  read(scope: Scope, id: Id): AsyncIterable<Uint8Array>;
  remove(scope: Scope, id: Id): Promise<void>;
}
export interface NotificationAdapter {
  notify(scope: Scope, actorId: Id, code: string): Promise<void>;
}
export interface ThemeAdapter {
  tokens: Readonly<Record<string, string>>;
  direction: "rtl" | "ltr";
}
export interface I18nAdapter {
  locale: string;
  translate(key: string, values?: Record<string, string>): string;
}
export interface QuotaAdapter {
  reserve(
    scope: Scope,
    actorId: Id,
    units: number,
    key: string,
  ): Promise<Result<{ reservationId: Id }>>;
  release(scope: Scope, id: Id): Promise<void>;
}
export interface HttpHandler<Req, Res> {
  handle(request: Req): Promise<Res>;
}
