import type {
  RouteItinerary,
  StationItem,
  TrainScheduleResponse,
  MultiDateResponse,
  QuotaItem,
  TrainCategoryItem,
  FareBreakdownItem,
  ChartingStatusResponse,
  WatchdogAlertItem,
  AgentConfig,
  AgentProviderOption,
  ChatMessage,
  AgentStep,
  VacancyFinderResponse,
  LiveTrainStatusResponse,
  PnrStatusResponse,
  TrainBusResponse,
} from '../types';

/**
 * Resolves the appropriate API base URL.
 * When running in the browser on any hosted web domain (e.g. irctcagent.techycsr.dev, vercel.app),
 * we always use relative '' so all requests seamlessly leverage the Vercel edge rewrite proxy (/api/*).
 * This eliminates cross-origin browser CORS preflight (OPTIONS) blocks entirely on mobile & desktop browsers.
 */
export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location) {
    const hostname = window.location.hostname;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return '';
    }
  }
  return (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
}

export const API_BASE_URL = getApiBaseUrl();

export const SERVER_UNREACHABLE =
  "Couldn't reach the server. If the site was idle it may be waking up, which can take up to a minute. Please try again.";
const SERVER_BUSY = 'The train data service is busy right now. Please try again in a moment.';

export async function searchStations(query: string): Promise<StationItem[]> {
  if (!query || query.trim().length < 1) return [];
  const res = await fetch(`${getApiBaseUrl()}/api/stations/search?q=${encodeURIComponent(query.trim())}`);
  if (!res.ok) throw new Error('Failed to fetch stations');
  return res.json();
}

export interface TrainSearchResult {
  train_number: string;
  train_name: string;
}

export async function searchTrains(query: string): Promise<TrainSearchResult[]> {
  if (!query || query.trim().length < 2) return [];
  const res = await fetch(`${getApiBaseUrl()}/api/trains/search?q=${encodeURIComponent(query.trim())}`);
  if (!res.ok) return [];
  return res.json();
}

export async function getPopularStations(): Promise<StationItem[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/stations/popular`);
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

export interface SearchChecked {
  searches: number;
  failed: number;
  left_out?: number;
  left_out_confirmed?: number;
}

export interface SearchResponse {
  status: string;
  origin: string;
  destination: string;
  date: string;
  total_evaluated: number;
  total_confirmed: number;
  lowest_fare: number;
  /** When the availability data was fetched from the source (UTC ISO-8601). */
  fetched_at?: string;
  /** Lookups made, lookups the source didn't answer, and journeys found but not sent. */
  checked?: SearchChecked;
  /** The server can also run an AI check of this search. */
  ai?: boolean;
  routes: RouteItinerary[];
}

export async function searchRoutesREST(
  fromCode: string,
  toCode: string,
  date: string,
  quota = 'GN',
  preferredClass?: string
): Promise<SearchResponse> {
  const params = new URLSearchParams({
    from: fromCode,
    to: toCode,
    date,
    quota,
  });
  if (preferredClass) {
    params.set('class', preferredClass);
  }

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/api/search?${params.toString()}`);
  } catch {
    // The free server sleeps when idle and can take up to a minute to wake up.
    throw new Error(SERVER_UNREACHABLE);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.status >= 500 ? SERVER_BUSY : 'Search request failed' }));
    throw new Error(err.message || 'Search failed');
  }
  return res.json();
}

/** What the AI adds to a normal search. Trains, seats, fares and times in it are live data. */
export interface AiSearchResponse {
  /** off: not set up on this server. partial: the AI did not answer in full. */
  status: 'ok' | 'partial' | 'off';
  /** Extra stations it named, checked for a change of train. */
  stations?: { code: string; name: string }[];
  /** Journeys the normal search didn't have. */
  routes?: RouteItinerary[];
  left_out?: number;
  failed_lookups?: number;
  /** Journeys it recommends, best first. Reasons and cautions are worked out from the live data. */
  picks?: { id: string; reasons: string[]; cautions: string[] }[];
}

export async function searchWithAi(fromCode: string, toCode: string, date: string, quota: string, travelClass?: string): Promise<AiSearchResponse> {
  const params = new URLSearchParams({ from: fromCode, to: toCode, date, quota });
  if (travelClass) params.set('class', travelClass);
  const res = await fetch(`${getApiBaseUrl()}/api/search/ai?${params.toString()}`);
  if (!res.ok) throw new Error('The AI check failed');
  return res.json();
}

/** What a via-station search looked at, so an empty page can say which part of the journey is missing. */
export interface ViaChecked {
  searches: number;
  answered: number;
  first_trains: number;
  first_confirmed: number;
  second_trains: number;
  second_confirmed: number;
  failed?: number;
  left_out?: number;
}

/** Journeys that go through one chosen station. viaCity: any station of that city will do. */
export async function searchViaStation(
  fromCode: string,
  viaCode: string,
  toCode: string,
  date: string,
  quota = 'GN',
  preferredClass?: string,
  viaCity = false
): Promise<SearchResponse & { via: string; checked: ViaChecked }> {
  const params = new URLSearchParams({ from: fromCode, via: viaCode, to: toCode, date, quota });
  if (preferredClass) params.set('class', preferredClass);
  if (viaCity) params.set('via_city', 'true');
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/api/search/via?${params.toString()}`);
  } catch {
    throw new Error(SERVER_UNREACHABLE);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.status >= 500 ? SERVER_BUSY : 'Search request failed' }));
    throw new Error(err.message || 'Search failed');
  }
  return res.json();
}

export async function getTrainSchedule(trainNo: string, date?: string): Promise<TrainScheduleResponse> {
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/trains/${encodeURIComponent(trainNo)}/schedule${qs}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Schedule lookup failed' }));
    throw new Error(err.error || 'Failed to fetch schedule');
  }
  return res.json();
}

export async function getLiveTrainStatus(trainNo: string, date?: string): Promise<LiveTrainStatusResponse> {
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/trains/${encodeURIComponent(trainNo)}/live-status${qs}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Live status lookup failed' }));
    throw new Error(err.error || 'Failed to fetch live status');
  }
  return res.json();
}

export async function getPnrStatus(pnr: string): Promise<PnrStatusResponse> {
  const res = await fetch(`${getApiBaseUrl()}/api/pnr/${encodeURIComponent(pnr)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'PNR lookup failed' }));
    throw new Error(err.error || 'Failed to fetch PNR status');
  }
  return res.json();
}

export async function getMultiDateAvailability(
  fromCode: string,
  toCode: string,
  startDate: string,
  days = 5,
  quota = 'GN'
): Promise<MultiDateResponse> {
  const params = new URLSearchParams({
    from: fromCode,
    to: toCode,
    start_date: startDate,
    days: days.toString(),
    quota,
  });
  const res = await fetch(`${getApiBaseUrl()}/api/availability/multi-date?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Failed to fetch multi-date availability');
  }
  return res.json();
}

export async function getQuotas(): Promise<QuotaItem[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/quotas`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.quotas || [];
  } catch {
    return [];
  }
}

export async function getTrainCategories(): Promise<TrainCategoryItem[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/trains/categories`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.categories || [];
  } catch {
    return [];
  }
}

export async function getFareBreakdown(fare: number, travelClass: string): Promise<FareBreakdownItem> {
  const params = new URLSearchParams({
    fare: fare.toString(),
    class: travelClass,
  });
  const res = await fetch(`${getApiBaseUrl()}/api/fares/breakdown?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Failed to fetch fare breakdown');
  }
  return res.json();
}

export async function getChartingStatus(depTime: string, date: string): Promise<ChartingStatusResponse> {
  const params = new URLSearchParams({
    dep_time: depTime,
    date,
  });
  const res = await fetch(`${getApiBaseUrl()}/api/charting/status?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Failed to fetch charting status');
  }
  return res.json();
}

export async function getVacancyFinder(
  trainNo: string,
  from: string,
  to: string,
  date: string,
  quota: string = 'GN'
): Promise<VacancyFinderResponse> {
  const params = new URLSearchParams({ train_no: trainNo, from, to, date, quota });
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/api/vacancy-finder?${params.toString()}`);
  } catch {
    throw new Error(SERVER_UNREACHABLE);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Could not fetch live data right now. Please try again.');
  }
  return res.json();
}

export async function getTrainBus(
  from: string,
  to: string,
  date: string,
  mode: 'mixed' | 'emergency' | 'trains' = 'mixed',
  maxLegs = 5,
  quota: string = 'GN',
  /** Trains only: every journey changes at this station. */
  via?: { code: string; wholeCity: boolean }
): Promise<TrainBusResponse> {
  const params = new URLSearchParams({ from, to, date, quota, mode, max_legs: String(maxLegs) });
  if (via) params.set('via', via.code);
  if (via?.wholeCity) params.set('via_city', 'true');
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/api/train-bus?${params.toString()}`);
  } catch {
    throw new Error(SERVER_UNREACHABLE);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Could not search train + bus journeys right now. Please try again.');
  }
  return res.json();
}

export async function subscribeWatchdog(payload: {
  train_no: string;
  doj: string;
  from_stn: string;
  to_stn: string;
  travel_class: string;
  quota: string;
  target_status?: string;
}): Promise<WatchdogAlertItem> {
  const res = await fetch(`${getApiBaseUrl()}/api/watchdog/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Could not create the seat alert');
  return res.json();
}

/** Asks the server to check live seats for the alerts kept in this browser. */
export async function checkSeatAlerts(alerts: WatchdogAlertItem[]): Promise<WatchdogAlertItem[]> {
  if (alerts.length === 0) return [];
  const res = await fetch(`${getApiBaseUrl()}/api/watchdog/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ alerts }),
  });
  if (!res.ok) throw new Error('Could not check seat alerts');
  const data = await res.json();
  return data.alerts || [];
}

export function getStreamUrl(fromCode: string, toCode: string, date: string, quota = 'GN'): string {
  const params = new URLSearchParams({
    from: fromCode,
    to: toCode,
    date,
    quota,
  });
  return `${getApiBaseUrl()}/api/search/stream?${params.toString()}`;
}

// ==========================================
// AGENTIC AI CLIENT HELPERS
// ==========================================

const AGENT_CONFIG_KEY = 'irctc_copilot_config_v1';

export function getStoredAgentConfig(): AgentConfig {
  try {
    const raw = localStorage.getItem(AGENT_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.provider) {
        // Automatically default to Ollama (gemma4:31b) if previously auto without custom key
        if (parsed.provider === 'auto' && !parsed.apiKey) {
          return {
            provider: 'ollama',
            apiKey: '',
            model: 'gemma4:31b',
            endpoint: parsed.endpoint || 'http://localhost:11434/v1',
          };
        }
        return parsed;
      }
    }
  } catch {}
  return {
    provider: 'ollama',
    apiKey: '',
    model: 'gemma4:31b',
    endpoint: 'http://localhost:11434/v1',
  };
}

export function saveStoredAgentConfig(cfg: AgentConfig): void {
  try {
    localStorage.setItem(AGENT_CONFIG_KEY, JSON.stringify(cfg));
  } catch {}
}

export async function fetchAgentProviders(): Promise<AgentProviderOption[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/agent/models`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.providers || [];
  } catch {
    return [];
  }
}

export interface StreamChatCallbacks {
  onStep: (step: AgentStep) => void;
  onDelta: (chunk: string) => void;
  onComplete: (data: {
    text: string;
    steps: AgentStep[];
    routes: RouteItinerary[];
    suggestions: string[];
  }) => void;
  onError: (err: Error) => void;
}

export async function streamAgentChat(
  messages: ChatMessage[],
  callbacks: StreamChatCallbacks,
  sessionId?: string,
  config?: Partial<AgentConfig>,
  signal?: AbortSignal
): Promise<void> {
  const payloadMessages = messages.map(m => ({
    role: m.role,
    content: m.content,
  }));

  const payload: Record<string, any> = {
    messages: payloadMessages,
  };
  if (sessionId) {
    payload.session_id = sessionId;
  }
  if (config && (config.provider || config.apiKey || config.model || config.endpoint)) {
    payload.config = {
      provider: config.provider,
      apiKey: config.apiKey || undefined,
      model: config.model || undefined,
      endpoint: config.endpoint || undefined,
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/api/agent/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      throw new Error(`Agent API responded with ${res.status}: ${res.statusText}`);
    }

    if (!res.body) {
      throw new Error('No response body from Agent API');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('data: ')) {
          const jsonStr = trimmed.slice(6);
          try {
            const event = JSON.parse(jsonStr);
            if (event.type === 'step') {
              callbacks.onStep(event.step);
            } else if (event.type === 'delta') {
              callbacks.onDelta(event.content);
            } else if (event.type === 'complete') {
              callbacks.onComplete({
                text: event.text || '',
                steps: event.steps || [],
                routes: event.routes || [],
                suggestions: event.suggestions || [],
              });
            } else if (event.type === 'error') {
              callbacks.onError(new Error(event.message || 'Unknown streaming error'));
            }
          } catch (e) {
            console.warn('Failed to parse SSE event:', jsonStr, e);
          }
        }
      }
    }
  } catch (err: any) {
    if (signal?.aborted) return;
    callbacks.onError(err instanceof Error ? err : new Error(String(err)));
  }
}
