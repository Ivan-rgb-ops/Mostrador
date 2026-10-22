import { config } from './config.js';

// Change the version when the substance of the documents changes.
export const LEGAL_VERSION = '2026-10-22';
export const legalAcceptance = () => ({ version: LEGAL_VERSION, acceptedAt: Date.now(), documents: ['terms', 'privacy', 'data-processing'], source: 'explicit-checkbox' });
export function publicLegalConfig() {
  const legal = config.legal;
  const missing = [];
  if (!legal.operatorName) missing.push('Nombre del titular');
  if (!legal.address) missing.push('Domicilio legal o comercial');
  if (!legal.email) missing.push('Correo público de contacto');
  if (!legal.hostRegion) missing.push('Ubicación del alojamiento y revisión de proveedores');
  if (!config.supportAdminIds.length) missing.push('Responsable de atención de solicitudes');
  if (!legal.approved) missing.push('Revisión y aprobación de los documentos');
  return { version: LEGAL_VERSION, operatorName: legal.operatorName, address: legal.address, taxId: legal.taxId,
    email: legal.email, hostRegion: legal.hostRegion, draft: missing.length > 0, missing,
    trialResponses: config.trialResponses, maxBots: config.maxBotsPerUser,
    requestsAvailable: config.supportAdminIds.length > 0 || process.env.NODE_ENV !== 'production',
    requestsMonitored: config.supportAdminIds.length > 0 };
}
