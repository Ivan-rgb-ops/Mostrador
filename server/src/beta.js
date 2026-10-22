import { db } from './db.js';
import { config } from './config.js';
export function assertBetaAccess(email, creating = false) {
  if (!config.beta.open && !config.beta.allowedEmails.includes(String(email).toLowerCase())) throw Object.assign(new Error('La beta está disponible por invitación. Contactá a Mostrador para habilitar tu correo.'), { status: 403, code: 'beta_invitation_required' });
  if (creating && db.users.length >= config.beta.maxAccounts) throw Object.assign(new Error('Se completaron los lugares de esta beta. Contactá a Mostrador para la próxima apertura.'), { status: 403, code: 'beta_full' });
}
