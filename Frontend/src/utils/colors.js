/**
 * ShadowNet Design Tokens
 * All colors match the specification exactly.
 */

// ── Classification Colors ────────────────────────────────────
export const CLASS_COLORS = {
  Benign:       '#10B981',
  DDoS:         '#F43F5E',
  DoS:          '#EF4444',
  PortScan:     '#F59E0B',
  BruteForce:   '#A78BFA',
  Bot:          '#EC4899',
  Heartbleed:   '#DC2626',
  Infiltration: '#7C3AED',
  Unknown:      '#64748B',
  WebAttack:    '#FB923C',
};

// ── Theme Colors ─────────────────────────────────────────────
export const THEME = {
  bg:            '#050810',
  cardBorder:    '#1E293B',
  primaryText:   '#CBD5E1',
  secondaryText: '#94A3B8',
  mutedText:     '#475569',
  labelText:     '#334155',
};

// ── Stats Card Colors ────────────────────────────────────────
export const STAT_COLORS = {
  totalFlows: '#6366F1',
  benign:     '#10B981',
  threats:    '#F43F5E',
  threatPct:  '#F59E0B',
};

// ── Helpers ──────────────────────────────────────────────────
export function getClassColor(className) {
  return CLASS_COLORS[className] || CLASS_COLORS.Unknown;
}
