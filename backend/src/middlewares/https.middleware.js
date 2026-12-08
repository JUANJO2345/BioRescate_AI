export function rejectPlainHttp(_req, res) {
  res.status(426).json({
    error: 'Conexión no segura rechazada. Use HTTPS con TLS 1.2+ (HU-36 / REQ-NF-006).',
  });
}

export function createPlainHttpRejectionApp() {
  return (_req, res) => {
    res.writeHead(426, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        error: 'Conexión no segura rechazada. Use HTTPS con TLS 1.2+ (HU-36 / REQ-NF-006).',
      })
    );
  };
}
