import { getSettings } from '../store/settings';

export const TERMS_URL = 'https://servipagos-web-372527136105.us-east1.run.app/terminos.html';
export const PRIVACY_URL = 'https://servipagos-web-372527136105.us-east1.run.app/privacidad.html';
export const RIGHTS_URL = `${PRIVACY_URL}#derechos`;

/** Solo se mide uso si la persona aceptó «datos de uso anónimos». Aún no se envía ningún evento. */
export function canTrack(): boolean {
  return getSettings().consents?.analytics.accepted === true;
}
