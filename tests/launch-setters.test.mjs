import test from 'node:test';
import assert from 'node:assert/strict';
import { assignedSetterWhatsapp } from '../server/launch-setters.js';
test('missing CRM phone resolves only for matching approved setter identity', () => {
 assert.equal(assignedSetterWhatsapp({followers:['JfNbRWZq1Wn6DfYOYbYF']},'Ignacio Irusta'),'https://wa.me/5493813682841');
 assert.equal(assignedSetterWhatsapp({followers:['AlC0z8zwdCBWwj87uuUw']},'Brenda Damato'),'https://wa.me/5491179027485');
 assert.equal(assignedSetterWhatsapp({followers:['AlC0z8zwdCBWwj87uuUw']},'Ignacio Irusta'),null);
 assert.equal(assignedSetterWhatsapp({},'Carol Garay'),null);
 assert.equal(assignedSetterWhatsapp({},'Carol Garay','m9luPSzHb2hAo2PlMhcW'),'https://wa.me/5491166808437');
 assert.equal(assignedSetterWhatsapp({followers:['yM3F5Y4rYbuT5tGmqeKl']},'Maria Eugenia Soliz'),'https://wa.me/5492216830607');
 assert.equal(assignedSetterWhatsapp({followers:['yM3F5Y4rYbuT5tGmqeKl']},'Maria Soliz'),'https://wa.me/5492216830607');
 assert.equal(assignedSetterWhatsapp({followers:['AlC0z8zwdCBWwj87uuUw']},'Maria Soliz'),null);
});
