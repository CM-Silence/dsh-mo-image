export function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function peerRejection(peer) {
  if (!peer || peer.signal?.aborted) return 401;
  return peer.principal?.kind === 'owner' ? undefined : 403;
}

function routeAccessRejection(ctx, req, peer) {
  // New hosts supply a live Peer after admitting the request.
  if (peer !== undefined) return peerRejection(peer);
  try {
    const connection = ctx.get?.('connection');
    if (typeof connection?.admit === 'function') {
      const admission = connection.admit(req);
      if (admission?.rejection === 401 || admission?.rejection === 403) return admission.rejection;
      if (admission?.peer) return peerRejection(admission.peer);
    } else if (typeof connection?.requestRejection === 'function') {
      const rejection = connection.requestRejection(req);
      if (rejection === undefined || rejection === 401 || rejection === 403) return rejection;
    }
  } catch (_error) {
    // Authentication service failures cannot grant access.
  }
  return 503;
}

export function registerPrivateRoute(ctx, route) {
  return ctx.webServer.register({
    ...route,
    auth: 'required',
    async handler(req, res, peer) {
      const rejection = routeAccessRejection(ctx, req, peer);
      if (rejection === undefined) return route.handler(req, res, peer);
      const error = rejection === 401 ? 'unauthorized'
        : rejection === 403 ? 'forbidden' : 'DSH authentication unavailable';
      return sendJson(res, rejection, { ok: false, error });
    }
  });
}
