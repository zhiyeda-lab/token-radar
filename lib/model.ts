// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// Where the house model multiplies every TVL by one flat constant, this model prices a pre-token
// protocol the way the market already prices its peers, using only the snapshot's own figures:
//
//   comps     = the token-bearing protocols in the snapshot, with a market cap above zero and a TVL
//               of at least $25M (a comparable must be of comparable scale: below that line a single
//               small token's market-cap-to-TVL ratio says nothing about a $500M protocol). Each
//               comp's ratio is its mcap_usd / tvl_usd, winsorised to [0.01, 4] so one runaway
//               ratio cannot bend a group.
//   multiple  = the protocol's category median ratio, shrunk toward its economic family's median,
//               which is itself shrunk toward the global median. A category with many traded peers
//               mostly speaks for itself; a category with one traded peer (or none) mostly inherits
//               its family. Shrinkage weights are stated in MODEL and shown on the dashboard.
//   implied   = tvl_usd x multiple x momentum x reach x maturity, where
//     momentum = 1 + clamp(change_7d, -40, 60) / 100 x 0.6   (seven-day TVL momentum)
//     reach    = 1 + 0.03 x min(chains - 1, 10)              (distribution a token could reach)
//     maturity = 0.85 + 0.30 x min(age_days, 1095) / 1095    (a track record with no token)
//   confidence grades how much to trust a row: how many comps priced its multiple, how widely those
//   comps disagree, whether the snapshot reports its growth and its age, and its scale.
//
// No protocol name is ever special-cased: the same functions score every row, and the dashboard
// recomputes each row from the factors the board ships, so the page and board.json cannot drift.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  comp_min_tvl_usd: number;
  ratio_floor: number;
  ratio_cap: number;
  family_shrink_k: number;
  category_shrink_k: number;
  momentum_weight: number;
  momentum_floor: number;
  momentum_cap: number;
  reach_per_chain: number;
  reach_max_extra_chains: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  comp_min_tvl_usd: 25_000_000,
  ratio_floor: 0.01,
  ratio_cap: 4,
  family_shrink_k: 4,
  category_shrink_k: 5,
  momentum_weight: 0.6,
  momentum_floor: -40,
  momentum_cap: 60,
  reach_per_chain: 0.03,
  reach_max_extra_chains: 10,
  maturity_floor: 0.85,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'comps-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 36;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The comparable-pricing evidence behind one row's multiple. */
export interface CompBasis {
  level: 'category' | 'family';
  family: string;
  category_n: number;
  family_n: number;
  group_median: number;
  group_p25: number;
  group_p75: number;
  multiple: number;
  multiple_low: number;
  multiple_high: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  model: {
    multiple: number;
    comp_level: 'category' | 'family';
    comp_family: string;
    comp_category_n: number;
    comp_family_n: number;
    comp_median: number;
    comp_p25: number;
    comp_p75: number;
    momentum_pct: number;
    momentum_multiplier: number;
    reach_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    confidence: number;
    confidence_grade: 'High' | 'Medium' | 'Low';
  };
  farm_steps: string[];
}

/** The dashboard's view of one row: the board row's figures plus its farm plan, shipped whole so the page shows exactly the strings board.json carries. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  multiple: number;
  comp_level: 'category' | 'family';
  comp_family: string;
  comp_n: number;
  comp_median: number;
  comp_p25: number;
  comp_p75: number;
  momentum_multiplier: number;
  reach_multiplier: number;
  maturity_multiplier: number;
  confidence: number;
  confidence_grade: 'High' | 'Medium' | 'Low';
  watchlist: boolean;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  ratio: number | null;
}

/** One line of the comparable table the dashboard's method panel shows. */
export interface CompGroup {
  scope: 'global' | 'family' | 'category';
  name: string;
  n: number;
  median: number;
  p25: number;
  p75: number;
  applied: number;
}

/** Everything the dashboard needs: the board, the live set, the comps and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  total_implied_usd: number;
  comps: CompGroup[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** The median of a non-empty list. */
function median(values: number[]): number {
  const a = [...values].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 === 1 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
}

/** The p-quantile of a non-empty list, nearest-rank. */
function quantile(values: number[], p: number): number {
  const a = [...values].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(p * a.length))]!;
}

interface GroupStats {
  n: number;
  median: number;
  p25: number;
  p75: number;
}

function statsOf(ratios: number[]): GroupStats {
  if (ratios.length === 0) return { n: 0, median: 0, p25: 0, p75: 0 };
  return { n: ratios.length, median: median(ratios), p25: quantile(ratios, 0.25), p75: quantile(ratios, 0.75) };
}

/** Blend a group's own figure toward its parent's, with weight k on the parent. */
function shrink(own: number, n: number, parent: number, k: number): number {
  return n === 0 ? parent : (n * own + k * parent) / (n + k);
}

/**
 * The economic family a category belongs to. Categories are DefiLlama's fine labels; a family pools
 * the categories whose tokens are priced on the same economics, so a thin category still has peers.
 */
const FAMILIES: Record<string, string> = {
  'Lending': 'Lending & credit',
  'CDP': 'Lending & credit',
  'CDP Manager': 'Lending & credit',
  'Uncollateralized Lending': 'Lending & credit',
  'Collateral Markets': 'Lending & credit',
  'Collateral Management': 'Lending & credit',
  'CeDeFi': 'Lending & credit',
  'Dexs': 'Trading & derivatives',
  'Derivatives': 'Trading & derivatives',
  'Options': 'Trading & derivatives',
  'Options Vault': 'Trading & derivatives',
  'Interest Rate Derivatives': 'Trading & derivatives',
  'Synthetics': 'Trading & derivatives',
  'Basis Trading': 'Trading & derivatives',
  'Leveraged Farming': 'Trading & derivatives',
  'Prediction Market': 'Trading & derivatives',
  'Yield': 'Vaults, yield & curators',
  'Yield Aggregator': 'Vaults, yield & curators',
  'Risk Curators': 'Vaults, yield & curators',
  'Onchain Capital Allocator': 'Vaults, yield & curators',
  'Liquidity Manager': 'Vaults, yield & curators',
  'Indexes': 'Vaults, yield & curators',
  'Farm': 'Vaults, yield & curators',
  'Reserve Currency': 'Vaults, yield & curators',
  'Liquid Staking': 'Staking & restaking',
  'Staking Pool': 'Staking & restaking',
  'Liquid Restaking': 'Staking & restaking',
  'Restaking': 'Staking & restaking',
  'Restaked BTC': 'Staking & restaking',
  'Anchor BTC': 'Staking & restaking',
  'Decentralized BTC': 'Staking & restaking',
  'Bridge': 'Bridges & cross-chain',
  'Canonical Bridge': 'Bridges & cross-chain',
  'Cross Chain Bridge': 'Bridges & cross-chain',
  'RWA': 'RWA & stablecoin issuers',
  'Stablecoin Issuer': 'RWA & stablecoin issuers',
  'Dual-Token Stablecoin': 'RWA & stablecoin issuers',
  'Algo-Stables': 'RWA & stablecoin issuers',
  'Stablecoin Wrapper': 'RWA & stablecoin issuers',
  'Chain': 'Chains & infrastructure',
  'Privacy': 'Chains & infrastructure',
  'Decentralized AI': 'Chains & infrastructure',
  'AI Agents': 'Chains & infrastructure',
  'DOR': 'Chains & infrastructure',
  'Launchpad': 'Chains & infrastructure',
};

export function familyOf(category: string | null): string {
  if (category === null) return 'Other protocols';
  return FAMILIES[category] ?? 'Other protocols';
}

/** The comparable evidence the snapshot itself carries, priced three ways: global, family, category. */
export interface CompTable {
  global: GroupStats;
  globalApplied: number;
  families: Map<string, { stats: GroupStats; applied: number }>;
  categories: Map<string, { stats: GroupStats; applied: number }>;
}

/**
 * Build the comparable table from the snapshot's token-bearing protocols. A comparable must record a
 * market cap above zero, hold at least the model's TVL floor, and not be an exchange: an exchange's
 * TVL is its customers' balances, not a protocol's locked value, so its ratio prices nothing here.
 */
export function buildComps(snapshot: Snapshot, model: ModelConstants = MODEL): CompTable {
  const ratioOf = (p: SnapshotProtocol): number =>
    clamp(p.mcap_usd! / p.tvl_usd, model.ratio_floor, model.ratio_cap);
  const comps = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd >= model.comp_min_tvl_usd && p.category !== 'CEX',
  );
  const global = statsOf(comps.map(ratioOf));
  const byFamily = new Map<string, number[]>();
  const byCategory = new Map<string, number[]>();
  for (const p of comps) {
    const fam = familyOf(p.category);
    byFamily.set(fam, [...(byFamily.get(fam) ?? []), ratioOf(p)]);
    if (p.category !== null) byCategory.set(p.category, [...(byCategory.get(p.category) ?? []), ratioOf(p)]);
  }
  const families = new Map<string, { stats: GroupStats; applied: number }>();
  for (const [fam, ratios] of byFamily) {
    const stats = statsOf(ratios);
    families.set(fam, { stats, applied: shrink(stats.median, stats.n, global.median, model.family_shrink_k) });
  }
  const categories = new Map<string, { stats: GroupStats; applied: number }>();
  for (const [cat, ratios] of byCategory) {
    const stats = statsOf(ratios);
    const famApplied = families.get(familyOf(cat))?.applied ?? global.median;
    categories.set(cat, { stats, applied: shrink(stats.median, stats.n, famApplied, model.category_shrink_k) });
  }
  return { global, globalApplied: global.median, families, categories };
}

/** The multiple one protocol is priced at, and the evidence behind it. */
export function compBasis(p: SnapshotProtocol, comps: CompTable, model: ModelConstants = MODEL): CompBasis {
  const family = familyOf(p.category);
  const fam = comps.families.get(family);
  const famApplied = fam?.applied ?? comps.globalApplied;
  const cat = p.category !== null ? comps.categories.get(p.category) : undefined;
  const catN = cat?.stats.n ?? 0;
  const famN = fam?.stats.n ?? 0;
  if (cat !== undefined && catN >= 4) {
    return {
      level: 'category',
      family,
      category_n: catN,
      family_n: famN,
      group_median: cat.stats.median,
      group_p25: cat.stats.p25,
      group_p75: cat.stats.p75,
      multiple: cat.applied,
      multiple_low: shrink(cat.stats.p25, catN, fam?.stats.p25 ?? comps.global.p25, model.category_shrink_k),
      multiple_high: shrink(cat.stats.p75, catN, fam?.stats.p75 ?? comps.global.p75, model.category_shrink_k),
    };
  }
  const group = fam ?? { stats: comps.global, applied: comps.globalApplied };
  return {
    level: 'family',
    family,
    category_n: catN,
    family_n: famN,
    group_median: group.stats.median,
    group_p25: group.stats.p25,
    group_p75: group.stats.p75,
    multiple: group.applied,
    multiple_low: shrink(group.stats.p25, group.stats.n, comps.global.p25, model.family_shrink_k),
    multiple_high: shrink(group.stats.p75, group.stats.n, comps.global.p75, model.family_shrink_k),
  };
}

/** A row's confidence, 5 to 97, from comp support, comp agreement, data completeness and scale. */
export function confidenceOf(p: SnapshotProtocol, basis: CompBasis, snapshot: Snapshot): number {
  let score = 26;
  const effN = basis.level === 'category' ? basis.category_n : basis.family_n;
  score += Math.round((30 * effN) / (effN + 6));
  const relIqr = (basis.group_p75 - basis.group_p25) / Math.max(basis.group_median, 0.01);
  if (relIqr <= 0.8) score += 12;
  else if (relIqr <= 1.6) score += 6;
  else if (relIqr <= 3) score -= 2;
  else score -= 12;
  score += p.change_7d !== null ? 7 : -7;
  score += p.listed_at !== null ? 7 : -7;
  score += p.category !== null ? 4 : -10;
  if (p.tvl_usd >= 250_000_000) score += 8;
  else if (p.tvl_usd >= snapshot.floor_usd) score += 5;
  else if (p.tvl_usd >= 20_000_000) score += 2;
  else score -= 2;
  return Math.round(clamp(score, 5, 97));
}

export const gradeOf = (score: number): 'High' | 'Medium' | 'Low' => (score >= 68 ? 'High' : score >= 45 ? 'Medium' : 'Low');

/** The full scoring of one protocol: its basis, its factors and its implied value. */
export function impliedValue(
  protocol: SnapshotProtocol,
  snapshot: Snapshot,
  comps: CompTable,
  model: ModelConstants = MODEL,
): { implied: number; low: number; high: number; basis: CompBasis; momentumPct: number; momentumMult: number; reachMult: number; maturityMult: number; age: number | null; confidence: number } {
  const basis = compBasis(protocol, comps, model);
  const age = ageDays(snapshot.as_of, protocol.listed_at);
  const momentumPct = clamp(finite(protocol.change_7d, 0), model.momentum_floor, model.momentum_cap);
  const momentumMult = protocol.change_7d === null ? 1 : 1 + (momentumPct / 100) * model.momentum_weight;
  const reachMult = 1 + model.reach_per_chain * Math.min(Math.max(protocol.chains.length - 1, 0), model.reach_max_extra_chains);
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const adj = momentumMult * reachMult * maturityMult;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * basis.multiple * adj));
  const low = Math.max(1, Math.round(protocol.tvl_usd * Math.min(basis.multiple_low, basis.multiple) * adj));
  const high = Math.max(implied, Math.round(protocol.tvl_usd * Math.max(basis.multiple_high, basis.multiple) * adj));
  return { implied, low, high, basis, momentumPct, momentumMult, reachMult, maturityMult, age, confidence: confidenceOf(protocol, basis, snapshot) };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The categories the watchlist's rule treats as a wrapped, staked or bridged product of another protocol. */
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)(\s|$)/;

/**
 * The part of the watchlist's wrapped-product screen the snapshot's own fields can compute: not a
 * bridge, staking or restaking category, no whole word wrapped, staked or staking in the name, and
 * the name does not begin with an exchange's. The screen's other half reads DefiLlama's parent
 * protocol record, which the snapshot does not carry, so above the floor the radar trusts the
 * watchlist itself and adds nothing: a protocol up there that the list leaves out failed a screen
 * on data this file does not hold, and a wrapped product of a traded token (WBTC is Bitcoin on
 * Ethereum) is not a protocol still waiting on a launch of its own.
 */
export function passesHouseScreen(p: SnapshotProtocol): boolean {
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const comps = buildComps(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug is ranked, whatever the model thinks of it.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar is the whole point of the board: every rankable pre-token protocol below the
  // watchlist floor that passes the house screen joins it, not a capped sample. Above the floor the
  // watchlist is the whole board (see passesHouseScreen): size is no proof a giant is pre-token.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd && passesHouseScreen(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => ({ p, v: impliedValue(p, snapshot, comps, model) }));
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    implied_low_usd: s.v.low,
    implied_high_usd: s.v.high,
    model: {
      // Full precision, never rounded: the dashboard recomputes each row from these factors and
      // checks it against board.json's implied value, and rounding here would break that equality.
      multiple: s.v.basis.multiple,
      comp_level: s.v.basis.level,
      comp_family: s.v.basis.family,
      comp_category_n: s.v.basis.category_n,
      comp_family_n: s.v.basis.family_n,
      comp_median: s.v.basis.group_median,
      comp_p25: s.v.basis.group_p25,
      comp_p75: s.v.basis.group_p75,
      momentum_pct: s.v.momentumPct,
      momentum_multiplier: s.v.momentumMult,
      reach_multiplier: s.v.reachMult,
      maturity_multiplier: s.v.maturityMult,
      age_days: s.v.age,
      confidence: s.v.confidence,
      confidence_grade: gradeOf(s.v.confidence),
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  if (p.tvl_usd >= 25_000_000) return 75;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  if (age < 730) return 35;
  return 30;
}

const HIGH_GAS = new Set(['Ethereum']);
const BTC_CHAINS = new Set(['Bitcoin', 'BSquared', 'CORE', 'Babylon Genesis', 'Mezo', 'Stacks']);
const LOW_GAS = new Set([
  'Solana', 'Base', 'Arbitrum', 'Optimism', 'Monad', 'Sui', 'Aptos', 'Binance', 'Polygon', 'Avalanche',
  'Ink', 'Plasma', 'Stellar', 'Flare', 'Berachain', 'Sonic', 'Linea', 'Scroll', 'zkSync Era', 'Mantle',
  'Tron', 'Ripple', 'Algorand', 'Noble', 'Near', 'Sei', 'Fantom', 'Gnosis', 'Celo', 'Moonbeam', 'Aurora',
  'Arc', 'Pharos', 'Robinhood Chain', 'Bittensor', 'Provenance', 'Cosmos', 'Osmosis', 'Injective',
]);

/** What one transaction on a chain costs, in the words a farmer budgets with. */
function gasFor(chain: string): string {
  if (HIGH_GAS.has(chain)) return 'about $12 of ETH for gas on Ethereum';
  if (BTC_CHAINS.has(chain)) return 'about $4 of BTC in network fees';
  if (LOW_GAS.has(chain)) return `under $1 of gas on ${chain}`;
  return `about $2 of gas on ${chain}`;
}

/** The category's core position and its second qualifying action, in words a farmer can follow. */
function playbook(p: SnapshotProtocol, capital: number, chain: string): { core: string; second: string; cadence: string } {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return {
      core: `Supply $${capital} of USDC as collateral to ${name} on ${chain} and leave the position open.`,
      second: `Borrow about 30% of the supplied value against the collateral, hold the borrowed asset for a week, then repay in full so the wallet shows a complete borrow cycle.`,
      cadence: `add $10 of collateral or adjust the borrow once`,
    };
  if (c.includes('dex'))
    return {
      core: `Provide $${capital} of liquidity to ${name}'s highest-volume pool on ${chain}, split evenly between the pool's two assets.`,
      second: `Make two small swaps through ${name}'s own interface each week so the wallet is a trading user, not only a liquidity provider.`,
      cadence: `swap about $10 and rebalance the pool position once`,
    };
  if (c.includes('bridge') || c.includes('canonical'))
    return {
      core: `Bridge $${capital} of USDC from Ethereum to ${chain} through ${name}, then use the bridged funds in one app on the destination chain.`,
      second: `Bridge a second, smaller amount back the other way a week later so the wallet has traffic in both directions.`,
      cadence: `bridge about $10 across and make one transaction on the far side`,
    };
  if (c.includes('liquid staking') || c.includes('staking pool'))
    return {
      core: `Stake $${capital} of the chain's native asset through ${name} on ${chain} and keep the liquid receipt token in the wallet.`,
      second: `Use half the receipt token as collateral or liquidity in one partner app the protocol's own page names, so the position earns beyond the stake.`,
      cadence: `stake about $10 more or claim and restake the rewards once`,
    };
  if (c.includes('restak'))
    return {
      core: `Deposit $${capital} of a supported staking asset into ${name} on ${chain} and pick an operator to delegate to when the app offers one.`,
      second: `Claim any points or rewards the protocol's dashboard shows and restake them instead of withdrawing.`,
      cadence: `add about $10 to the restake or update the delegation once`,
    };
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('options') || c.includes('synthetic'))
    return {
      core: `Deposit $${capital} of USDC as margin on ${name} and open one small position hedged with an equal spot holding, so the farm is volume, not a bet.`,
      second: `Close and reopen the hedge once a week at the same small size; keep total exposure under the deposited margin.`,
      cadence: `roll the hedge once at the same small size`,
    };
  if (c.includes('basis'))
    return {
      core: `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and keep the vault shares.`,
      second: `Deposit a second $25 tranche two weeks later so the wallet's deposits span more than one funding period.`,
      cadence: `check the vault's funding rate and add $10 once`,
    };
  if (c.includes('rwa'))
    return {
      core: `Complete ${name}'s onboarding or KYC if it asks for it, then mint or subscribe $${capital} of its tokenised asset on ${chain}.`,
      second: `Hold the asset through one full yield or coupon period instead of redeeming early, and keep the distribution it pays.`,
      cadence: `check the asset's distribution page and add $10 once`,
    };
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk') || c.includes('liquidity manager') || c.includes('yield'))
    return {
      core: `Deposit $${capital} of USDC into one vault that ${name} curates or runs on ${chain} and keep the vault shares.`,
      second: `Split a second $25 deposit into a different vault or market under the same curator so the wallet is not riding on one strategy.`,
      cadence: `add $10 to one vault or move $10 between two of its vaults once`,
    };
  if (c.includes('stable') || c.includes('algo'))
    return {
      core: `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}, using the collateral type its app lists first.`,
      second: `Use the minted stablecoin in one partner app (a lending market or a pool) instead of leaving it idle in the wallet.`,
      cadence: `mint or deposit about $10 more once`,
    };
  if (c.includes('chain'))
    return {
      core: `Bridge $${capital} of assets onto ${chain === p.name ? 'the chain' : chain} and make the wallet a real user of ${name}: fund it, then transact in its flagship app.`,
      second: `Stake or delegate a small amount to a validator if the chain offers it, and vote on one governance proposal when one is live.`,
      cadence: `make two ordinary transactions on the chain`,
    };
  if (c.includes('insurance'))
    return {
      core: `Supply $${capital} of capital to ${name}'s cover pool on ${chain}, or buy one small cover policy if supplying is closed.`,
      second: `Renew or extend the position once before it lapses so coverage is continuous across two periods.`,
      cadence: `check the pool's capacity and add $10 once`,
    };
  if (c.includes('prediction'))
    return {
      core: `Fund $${capital} on ${name} and place one small position in its most liquid market.`,
      second: `Settle the first position at expiry and place a second one, so the wallet shows completed markets, not one open bet.`,
      cadence: `place one small position in a new market`,
    };
  if (c.includes('payment'))
    return {
      core: `Route $${capital} of real payments or balance through ${name} on ${chain}: receive once and send once, as a user would.`,
      second: `Keep a working balance in the account between payments instead of emptying it after each one.`,
      cadence: `make one payment of about $10`,
    };
  if (c.includes('launchpad'))
    return {
      core: `Register the wallet on ${name} and complete one participation of about $${capital} in a live launch on ${chain}.`,
      second: `Claim and hold whatever the launch distributes for at least one month instead of selling on day one.`,
      cadence: `check the launch calendar and join one waitlist or sale`,
    };
  return {
    core: `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`,
    second: `Make one more deposit of $25 two weeks later so the position is built in tranches, not in a single day.`,
    cadence: `make one qualifying deposit, swap or vote`,
  };
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const book = playbook(p, capital, chain);
  const multi = p.chains.length > 1 ? p.chains[1]! : null;
  return [
    {
      text: `Use a fresh wallet for this farm alone. Fund it on ${chain} with the position's capital plus enough of the chain's gas token to cover about ten transactions, and keep the seed phrase offline.`,
      cost: gas,
      time: '10 minutes',
    },
    {
      text: book.core,
      cost: `$${capital} of capital and ${gas}`,
      time: '20 minutes to set up',
    },
    {
      text: book.second,
      cost: `about $25 of extra capital at most, and ${gas}`,
      time: '15 minutes',
    },
    {
      text: multi !== null
        ? `Repeat the core position once on ${multi}, the protocol's second chain, at half size, so the wallet is active on more than one of its ${p.chains.length} chains. Each week, ${book.cadence}.`
        : `Each week, ${book.cadence} on ${chain}, so the wallet reads as a continuing user rather than a one-day visitor.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days, then open the protocol's own points or rewards page and claim only from the link it publishes there. A token, if one comes, is priced off snapshots of exactly this kind of history.`,
      cost: `the $${capital} stays in the position, and never pay anyone to claim`,
      time: `${hold} days, then 10 minutes to check`,
    },
    {
      text: `Log the wallet, every date, amount and transaction hash in a farm log. Unwind in the reverse order you entered, and never bridge out through a link you have not reached from the protocol's own page.`,
      cost: 'nothing but the log, and gas to exit at the end',
      time: '5 minutes a week',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow, watchlist: Set<string>): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    implied_low_usd: row.implied_low_usd,
    implied_high_usd: row.implied_high_usd,
    multiple: row.model.multiple,
    comp_level: row.model.comp_level,
    comp_family: row.model.comp_family,
    comp_n: row.model.comp_level === 'category' ? row.model.comp_category_n : row.model.comp_family_n,
    comp_median: row.model.comp_median,
    comp_p25: row.model.comp_p25,
    comp_p75: row.model.comp_p75,
    momentum_multiplier: row.model.momentum_multiplier,
    reach_multiplier: row.model.reach_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    confidence: row.model.confidence,
    confidence_grade: row.model.confidence_grade,
    watchlist: watchlist.has(row.slug),
    farm_steps: row.farm_steps,
  };
}

/** The comparable table in the flat form the dashboard's method panel renders. */
export function compGroups(snapshot: Snapshot, model: ModelConstants = MODEL): CompGroup[] {
  const comps = buildComps(snapshot, model);
  const out: CompGroup[] = [
    { scope: 'global', name: 'All comparable protocols', n: comps.global.n, median: round4(comps.global.median), p25: round4(comps.global.p25), p75: round4(comps.global.p75), applied: round4(comps.globalApplied) },
  ];
  for (const [name, g] of [...comps.families.entries()].sort((a, b) => b[1].stats.n - a[1].stats.n)) {
    out.push({ scope: 'family', name, n: g.stats.n, median: round4(g.stats.median), p25: round4(g.stats.p25), p75: round4(g.stats.p75), applied: round4(g.applied) });
  }
  for (const [name, g] of [...comps.categories.entries()].sort((a, b) => b[1].stats.n - a[1].stats.n)) {
    out.push({ scope: 'category', name, n: g.stats.n, median: round4(g.stats.median), p25: round4(g.stats.p25), p75: round4(g.stats.p75), applied: round4(g.applied) });
  }
  return out;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const watch = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watch.has(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    total_implied_usd: board.reduce((n, r) => n + r.implied_value_usd, 0),
    comps: compGroups(snapshot, model),
    rows: board.map((r) => radarRow(r, watch)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100 to 4000`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
