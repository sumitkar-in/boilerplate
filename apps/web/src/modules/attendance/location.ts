/** The browser's position, or nothing when the person or the device will not give one. */
export function currentPosition(): Promise<{
  latitude?: number;
  longitude?: number;
}> {
  if (!navigator.geolocation) return Promise.resolve({});
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      () => resolve({}),
      { timeout: 10_000 },
    ),
  );
}
