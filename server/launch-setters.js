// Approved roster and work WhatsApp numbers: Jota's Datos de Setters image, 17 Nov 2026.
// Server-only: return one link only when both assignment ID and advisor name agree.
const setters = [
 ['RYQkQp4ePHetu333HZA0', ['Tomás Mórtola'], '5491127071130'],
 ['JfNbRWZq1Wn6DfYOYbYF', ['Ignacio Joaquin Irusta', 'Ignacio Irusta'], '5493813682841'],
 ['AlC0z8zwdCBWwj87uuUw', ['Carola Damato', 'Brenda Damato'], '5491179027485'],
 ['yM3F5Y4rYbuT5tGmqeKl', ['María Eugenia Soliz', 'Eugenia Soliz', 'Maria Soliz'], '5492216830607'],
 ['m9luPSzHb2hAo2PlMhcW', ['Carol Garay', 'Carol'], '5491166808437'],
 ['BRNLQYAp1Adrg4I24VVM', ['Nahuel Iasci', 'Nahuel'], '5491139177149'],
];
const normalized = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
export function assignedSetterWhatsapp(contact, advisorName, setterId) {
 const ids = new Set([...(Array.isArray(contact.followers) ? contact.followers : []), setterId].filter(Boolean));
 const matches = setters.filter(([id, names]) => ids.has(id) && names.some(name => normalized(name) === normalized(advisorName)));
 return matches.length === 1 ? `https://wa.me/${matches[0][2]}` : null;
}
