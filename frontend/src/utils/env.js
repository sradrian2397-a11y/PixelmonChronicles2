// Production is always same-origin; localhost DEV uses the browser's loopback hostname.
const devHost=window.location.hostname==='127.0.0.1'?'127.0.0.1':'localhost';
export const ENV=Object.freeze({REACT_APP_BACKEND_URL:import.meta.env.DEV?`http://${devHost}:3020`:''});
