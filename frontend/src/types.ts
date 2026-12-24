export interface StationItem {
  code: string;
  name: string;
  city: string;
  state: string;
  cluster?: string;
  is_junction?: boolean;
}

export interface TrainCategoryInfo {
  category: string;
  label: string;
  badge: string;
  speed_tier: string;
  color: string;
}

export interface TrainLeg {
  train_no: string;
  train_name: string;
  category?: TrainCategoryInfo;
  from: string;
  to: string;
  departure: string;
  arrival: string;
  dep_time_only?: string;
  arr_time_only?: string;
  day_of_journey?: string;
  /** Departure calendar date, YYYY-MM-DD (from the API). */
  dep_date?: string;
  /** Arrival calendar date, YYYY-MM-DD (from the API). */
  arr_date?: string;
  from_name?: string | null;
  to_name?: string | null;
  duration: string;
  alt_from: string[];
  alt_to: string[];
  seats: Record<string, string>;
  /** ConfirmTkt's estimate for waitlisted classes, e.g. { "3A": "78% Chance" }. */
  chances?: Record<string, string>;
  fares: Record<string, number>;
}

export interface RouteItinerary {
  id: string;
  rank: number;
  score: number;
  type: 'DIRECT' | '1_TRANSFER' | 'SAME_TRAIN_SPLIT' | 'POINT_BEYOND';
  origin: string;
  destination: string;
  hub: string;
  corridor: string;
  is_detour: boolean;
  detour_ratio: number;
  transfer_type: string;
  inter_station_transfer?: boolean;
  hub_distance_km?: number;
  recommended_cab_mins?: number;
  confirmation_probability?: number;
  layover_risk: string;
  layover_minutes: number;
  layover_str: string;
  total_duration_minutes: number;
  total_duration_str: string;
  best_fare: number;
  best_fare_class: string;
  fares_by_class: Record<string, number>;
  booking_confidence: 'CONFIRMED' | 'RAC' | 'WAITLIST' | 'REGRET';
  summary: string;
  primary_category?: string;
  lifehack_type?: 'SAME_TRAIN_SPLIT' | 'POINT_BEYOND' | null;
  lifehack_tip?: string;
  booking_origin?: string;
  boarding_station?: string;
  split_station?: string;
  irctc_link?: string;
  /** Found at a station named by the AI, not by the normal search. */
  ai_found?: boolean;
  legs: TrainLeg[];
}

export interface TrainStopItem {
  code: string;
  name: string;
  arrival: string;
  departure: string;
  halt: string;
  platform: string;
  distance_km: string;
  day: number;
  lat?: number | null;
  lon?: number | null;
}

export interface LiveStatusStop {
  code: string;
  name: string;
  scheduled_arrival: string;
  scheduled_departure: string;
  actual_arrival: string;
  actual_departure: string;
  delay_minutes: number;
  platform: string;
  has_arrived: boolean;
  has_departed: boolean;
}

export interface PnrStatusResponse {
  pnr: string;
  train_no: string | null;
  train_name: string | null;
  doj: string | null;
  from_station: string | null;
  to_station: string | null;
  boarding_point: string | null;
  travel_class: string | null;
  chart_prepared: boolean;
  passenger_count: number | null;
  passenger_status: string | null;
  departure_time: string | null;
  arrival_time: string | null;
  platform: string | null;
  booking_fare: number | null;
  ticket_fare: number | null;
}

export interface LiveTrainStatusResponse {
  train_no: string;
  departed: boolean;
  terminated: boolean;
  current_station_code: string | null;
  current_station_name: string | null;
  last_updated: string | null;
  stops: LiveStatusStop[];
}

export interface TrainScheduleResponse {
  train_no: string;
  train_name: string;
  source: string;
  destination: string;
  total_duration: string;
  has_pantry: boolean;
  punctuality_rating?: number;
  food_rating?: number;
  cleanliness_rating?: number;
  stops: TrainStopItem[];
}

export interface MultiDateItem {
  date: string;
  iso_date: string;
  day_name: string;
  formatted_display: string;
  total_direct_trains: number;
  confirmed_trains: number;
  rac_trains: number;
  status_label: string;
  /** The source didn't answer for this date, so the counts mean nothing. */
  unknown?: boolean;
  lowest_fare: number;
}

export interface MultiDateResponse {
  from: string;
  to: string;
  quota: string;
  dates: MultiDateItem[];
}

export interface QuotaItem {
  code: string;
  name: string;
  short_name: string;
  desc: string;
  eligibility: string;
  advance_days: number;
}

export interface TrainCategoryItem {
  id: string;
  label: string;
  badge: string;
  description: string;
}

export interface FareBreakdownItem {
  total_fare: number;
  base_fare: number;
  reservation_fee: number;
  superfast_surcharge: number;
  dynamic_surge: number;
  gst: number;
  gst_rate: string;
  travel_class: string;
  currency: string;
}

export interface WatchdogAlertItem {
  id: string;
  train_no: string;
  train_name?: string;
  doj: string;
  from_stn: string;
  to_stn: string;
  travel_class: string;
  quota: string;
  target_status: string;
  created_at: string;
  triggered_at?: string;
  status: string;
  last_checked?: string;
  last_seen_seats?: string;
}

export interface ChartingStatusResponse {
  scheduled_departure: string;
  first_chart_time: string;
  second_chart_time: string;
  is_first_chart_prepared: boolean;
  is_second_chart_prepared: boolean;
  is_current_booking_open: boolean;
  minutes_to_departure: number;
  minutes_to_first_chart: number;
  status_code: string;
  status_label: string;
  guidance_tip: string;
}

export interface SearchState {
  fromStation: StationItem;
  toStation: StationItem;
  date: string;
  quota: string;
  classCode: string;
}

export type LLMProviderId = 'auto' | 'gemini' | 'openai' | 'ollama';

export interface AgentConfig {
  provider: LLMProviderId;
  apiKey?: string;
  model?: string;
  endpoint?: string;
}

export interface AgentStep {
  id?: string;
  label: string;
  type: 'thinking' | 'tool_call' | 'tool_result' | 'error';
  toolName?: string;
  input?: any;
  output?: any;
  elapsedMs?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  status?: 'sending' | 'streaming' | 'done' | 'error';
  steps?: AgentStep[];
  routes?: RouteItinerary[];
  suggestions?: string[];
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface AgentProviderOption {
  id: LLMProviderId;
  name: string;
  description: string;
  default: boolean;
  requiresKey: boolean;
  endpointDefault?: string;
  models?: string[];
}

export interface SeatHopSuggestion {
  hub_code: string;
  hub_name: string;
  class: string;
  /** Both parts have a confirmed seat. Otherwise at least one is RAC. */
  confirmed?: boolean;
  leg1: { from: string; to: string; class?: string; status: string };
  leg2: { from: string; to: string; class?: string; status: string };
}

export interface VacancyFinderResponse {
  train_number: string;
  train_name: string | null;
  found: boolean;
  from_station: string;
  to_station: string;
  date: string;
  departure_time: string | null;
  arrival_time: string | null;
  duration: string | null;
  availability: Record<string, { raw_status: string; is_available: boolean; is_rac: boolean; is_waitlist: boolean; is_regret: boolean }>;
  fares_by_class: Record<string, number>;
  seat_hops: SeatHopSuggestion[];
  stops_checked?: number;
  charting_status: ChartingStatusResponse | null;
}

// ---------- Train + Bus ----------

export interface TrainBusTrainLeg {
  mode: 'train';
  train_no: string;
  train_name: string;
  category?: TrainCategoryInfo;
  from: string;
  to: string;
  from_name: string;
  to_name: string;
  dep: string; // YYYY-MM-DDTHH:MM (IST)
  arr: string;
  duration: string;
  seats: Record<string, string>;
  chances?: Record<string, string>;
  fares: Record<string, number>;
  best_fare: number;
  best_class: string | null;
  confirmed_classes: string[];
  booking_link: string;
  seat_kind: 'CONFIRMED' | 'RAC' | 'WAITLIST' | 'UNKNOWN';
}

export interface TrainBusBackupBus {
  dep: string;
  arr: string;
  operator: string;
  from_stop: string;
}

export interface TrainBusBusLeg {
  mode: 'bus';
  operator: string;
  operator_full: string;
  state: string;
  route_name: string;
  bus_class: string;
  book_url: string;
  estimated_times: boolean;
  from_stop: string;
  to_stop: string;
  from_city: string;
  to_city: string;
  dep: string;
  arr: string;
  duration: string;
  seat_kind: 'NOT_LIVE';
  private_link: string;
  backups: TrainBusBackupBus[];
}

export type TrainBusLeg = TrainBusTrainLeg | TrainBusBusLeg;

export interface TrainBusChange {
  code: string;
  city: string;
  name: string;
  from_mode: 'train' | 'bus';
  to_mode: 'train' | 'bus';
  wait_minutes: number;
  wait_str: string;
  transfer_km: number;
  bus_stop: string | null;
}

export interface TrainBusJourney {
  id: string;
  pattern: string;
  modes: ('train' | 'bus')[];
  leg_count: number;
  change_count: number;
  legs: TrainBusLeg[];
  changes: TrainBusChange[];
  dep: string;
  arr: string;
  total_minutes: number;
  total_str: string;
  train_fare: number;
  all_trains_confirmed: boolean;
  has_bus: boolean;
  bus_legs: number;
  train_legs: number;
  score: number;
  rank: number;
}

export type TrainBusMode = 'mixed' | 'emergency' | 'trains';

export interface TrainBusResponse {
  status: string;
  mode: TrainBusMode;
  origin: string;
  destination: string;
  date: string;
  fetched_at: string;
  journeys: TrainBusJourney[];
  places: { code: string; name: string; city: string; bus_stops: number }[];
  bus_data_available: boolean;
  bus_stops_near_origin?: number;
  bus_stops_near_destination?: number;
  source?: { name: string | null; url: string | null; updated: string | null };
  /** What the search checked: live train searches, trains seen and how many had confirmed seats. */
  checked?: TrainBusChecked;
}

export interface TrainBusChecked {
  train_searches: number;
  searches_answered: number;
  trains_seen: number;
  trains_confirmed: number;
  towns: number;
  failed?: number;
  left_out?: number;
}
