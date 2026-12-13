import { Capacitor, registerPlugin } from '@capacitor/core';

const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

const WEB_GEO_OPTIONS = {
  enableHighAccuracy: true,
  maximumAge: 0,
  timeout: 10000,
};

export function isNativeBackgroundTracking() {
  return Capacitor.isNativePlatform();
}

/**
 * Starts continuous GPS tracking:
 * - On Native Android (Capacitor): uses @capacitor-community/background-geolocation
 *   with a persistent foreground notification so tracking continues when the screen
 *   is locked or while Waze / Google Maps is open.
 * - On Web browsers (Vercel PWA): uses standard navigator.geolocation.watchPosition.
 *
 * Returns a cleanup function that stops the active watcher safely.
 */
export function startLocationTracking({ onPosition, onError }) {
  if (Capacitor.isNativePlatform()) {
    let watcherId = null;
    let stopped = false;

    BackgroundGeolocation.addWatcher(
      {
        backgroundTitle: 'TAG Control activo',
        backgroundMessage:
          'TAG Control activo · Detectando pórticos en ruta',
        requestPermissions: true,
        stale: false,
        distanceFilter: 10,
      },
      (location, error) => {
        if (stopped) return;

        if (error) {
          if (typeof onError === 'function') {
            onError({
              code: error.code === 'NOT_AUTHORIZED' ? 1 : 2,
              message: error.message || 'Error de geolocalización nativa',
            });
          }
          return;
        }

        if (location && typeof onPosition === 'function') {
          onPosition({
            coords: {
              latitude: location.latitude,
              longitude: location.longitude,
              accuracy: location.accuracy,
              speed: location.speed,
              heading: location.bearing,
            },
            timestamp: location.time || Date.now(),
          });
        }
      }
    )
      .then((id) => {
        if (stopped) {
          BackgroundGeolocation.removeWatcher({ id }).catch(() => {});
        } else {
          watcherId = id;
        }
      })
      .catch((err) => {
        if (!stopped && typeof onError === 'function') {
          onError({
            code: 2,
            message: err?.message || 'No se pudo iniciar el GPS en segundo plano.',
          });
        }
      });

    return () => {
      stopped = true;
      if (watcherId) {
        const idToRemove = watcherId;
        watcherId = null;
        BackgroundGeolocation.removeWatcher({ id: idToRemove }).catch(() => {});
      }
    };
  }

  // Web PWA (Vercel): keep exact navigator.geolocation.watchPosition behavior
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    if (typeof onError === 'function') {
      onError({
        code: 0,
        unsupported: true,
        message: 'Tu navegador no soporta geolocalización GPS.',
      });
    }
    return () => {};
  }

  const watchId = navigator.geolocation.watchPosition(
    onPosition,
    onError,
    WEB_GEO_OPTIONS
  );

  return () => {
    navigator.geolocation.clearWatch(watchId);
  };
}
