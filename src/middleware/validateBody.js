export function validateBody(schema) {
  return (request, _response, next) => {
    request.input = schema.parse(request.body ?? {});
    next();
  };
}
