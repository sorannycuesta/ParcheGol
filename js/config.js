const enMiComputador = ['localhost', '127.0.0.1'].includes(location.hostname);

export const API_URL = enMiComputador
    ? 'http://localhost:8080'
    : 'https://back-boleteria.onrender.com'
