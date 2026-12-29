// Saludo según la hora.
export type Momento = 'manana' | 'tarde' | 'noche'
export function saludoSegunHora(hora: number): { texto: string; emoji: string; momento: Momento } {
  if (hora >= 5 && hora < 12) return { texto: 'Buen día', emoji: '☀️', momento: 'manana' }
  if (hora >= 12 && hora < 19) return { texto: 'Buenas tardes', emoji: '👋', momento: 'tarde' }
  return { texto: 'Buenas noches', emoji: '🌙', momento: 'noche' }
}
