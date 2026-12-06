export function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

export function respond(response, data = null, message = '', status = 200) {
  return response.status(status).json({ success: true, data, message });
}
