// Datos ficticios compartidos por la demo y sus comprobaciones de comportamiento.
export const TAGS = [
  { id: 'envios', title: 'Envíos', text: 'Repartimos en el barrio en el día. Pedidos hasta las 15 h.', words: ['envio', 'envios', 'reparto', 'repartos', 'entrega', 'domicilio', 'delivery', 'llevan'] },
  { id: 'pagos', title: 'Pagos', text: 'Efectivo, transferencia y Mercado Pago. Tarjeta de crédito en 3 cuotas.', words: ['pago', 'pagos', 'pagar', 'tarjeta', 'mercado', 'cuotas', 'efectivo', 'transferencia'] },
  { id: 'horarios', title: 'Horarios', text: 'Lunes a sábado de 7 a 20. Domingos de 8 a 13.', words: ['horario', 'horarios', 'abren', 'abierto', 'cierran', 'hora', 'domingo', 'domingos'] },
  { id: 'tortas', title: 'Tortas', text: 'Tortas por encargo, con 48 horas de anticipación.', words: ['torta', 'tortas', 'encargo', 'cumpleanos', 'cumple', 'pedido'] },
  { id: 'precios', title: 'Precios', text: 'Pan de campo: $4.800. Medialunas: $7.200 la docena. Valores de ejemplo.', words: ['precio', 'precios', 'cuanto', 'cuesta', 'cuestan', 'vale', 'valor', 'valores', 'pan', 'medialunas'] },
];

export const CHIPS = ['¿Hacen envíos?', '¿Aceptan Mercado Pago?', '¿Hasta qué hora abren?', '¿Hacen tortas?', '¿Cuánto cuesta el pan?'];
export const MISS = 'No tengo esa información. ¿Querés que te contacte una persona?';

export function normalizeQuery(value) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');
}

export function getDemoReply(question, sources) {
  const words = normalizeQuery(question).split(/\s+/);
  const tag = TAGS.find((item) => item.words.some((word) => words.includes(word)));
  if (tag && sources[tag.id]) return { tag: tag.title, sourceId: tag.id, text: tag.text };
  return { text: MISS, miss: true };
}
