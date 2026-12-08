// Geolocation API wrapped in a Promise, so it can be awaited like fetch().

export class GeoError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'GeoError';
    this.kind = kind;
  }
}

// error.code of GeolocationPositionError: 1, 2, 3
const GEO_ERRORS = {
  1: ['geo-denied', 'You did not allow the page to see your location. Choose a realm by hand instead.'],
  2: ['geo-unavailable', 'Your device could not work out where you are.'],
  3: ['geo-timeout', 'Finding your location took too long.'],
};

export function getPosition({ timeout = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new GeoError('geo-unsupported', 'This browser does not support geolocation.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }),
      (error) => {
        const [kind, message] = GEO_ERRORS[error.code] ?? ['geo-unavailable', error.message];
        reject(new GeoError(kind, message));
      },
      { timeout, maximumAge: 10 * 60 * 1000, enableHighAccuracy: false },
    );
  });
}
