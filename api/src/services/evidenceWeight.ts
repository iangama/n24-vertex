type Note = { rating: number };

const clamp = (x:number, a:number, b:number) => Math.max(a, Math.min(b, x));

export function weightFromNotes(notes: Note[]) {
  // Sem notas => peso neutro (0.6)
  if (!notes || notes.length === 0) {
    return { weight: 0.6, explain: { avg: 0, disagreement: 0, notes: 0 } };
  }

  // rating -2..+2 => normaliza [-1..+1]
  const vals = notes.map(n => clamp(n.rating, -2, 2) / 2);

  const avg = vals.reduce((a,b)=>a+b,0) / vals.length;

  // discordância (0..1): desvio médio absoluto
  const mad = vals.reduce((a,v)=>a + Math.abs(v - avg), 0) / vals.length;

  const base = 0.6;
  const adjusted = base + 0.3 * avg;         // +/- 30%
  const penalized = adjusted * (1 - 0.6*mad); // penaliza discordância
  const weight = clamp(penalized, 0.2, 1.0);

  return {
    weight,
    explain: {
      avg: Number(avg.toFixed(3)),
      disagreement: Number(mad.toFixed(3)),
      notes: vals.length
    }
  };
}
