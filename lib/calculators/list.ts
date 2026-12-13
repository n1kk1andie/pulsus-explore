// The five public calculators: their address, title, app and one-line lead.
// Data only, so the map app's menu and front page can list them too.
export const CALCULATORS = [
  { id: "risk", title: "Risk exposure calculator", app: "Pulsus Risk", lead: "List your main risks, how likely each is in a year and what it would cost. See the expected yearly loss and which risks carry most of it." },
  { id: "cash", title: "Cash optimisation calculator", app: "Pulsus Cash", lead: "What cash held above what you need, emergency cash-outs and cash-in-transit trips cost you in a year." },
  { id: "recon", title: "Reconciliation cost calculator", app: "Pulsus Recon", lead: "What your team's reconciliation hours, and the amounts written off or left unexplained, cost in a year." },
  { id: "cx", title: "NPS calculator", app: "Pulsus CX", lead: "Your Net Promoter Score from your own survey counts, and, if you choose, the yearly revenue at risk from unhappy customers who leave." },
  { id: "talent", title: "Employee turnover cost calculator", app: "Pulsus Talent", lead: "Your staff turnover rate and what replacing the people who left costs in a year." },
] as const;
