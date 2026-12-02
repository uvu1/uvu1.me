export function requireMethod(request, methods = ['GET'], reply = init => new Response(null, init)) {
  if (methods.includes(request.method)) return null;
  return reply({ status: 405, headers: { Allow: methods.join(', ') } });
}
