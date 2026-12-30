// Prices and numbers the German way: "24,50 €", "2.790".
const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const number = new Intl.NumberFormat('de-DE')

export const formatEuro = (value) => euro.format(Number(value) || 0)
export const formatNumber = (value) => number.format(Number(value) || 0)
export const formatCards = (count) => `${formatNumber(count)} ${count === 1 ? 'Karte' : 'Karten'}`
