const operations: Record<string, string> = {
  'auth/signup': 'post name email password',
  'auth/login': 'post email password',
  'auth/me': 'get',
  'auth/logout': 'post',
  'auth/refresh': 'post',
  'auth/resend': 'post',
  'auth/forgot': 'post email',
  'auth/verify': 'post token',
  'auth/reset': 'post token password',
  'auth/sessions': 'get',
  'auth/sessions/{id}': 'delete',
  sites: 'get|post url minutes',
  'sites/{id}': 'get|patch url minutes paused|delete',
  'sites/{id}/runs/{run}': 'get',
  billing: 'get',
  'billing/orders': 'post plan',
  'billing/cancel': 'post',
  'billing/dismiss': 'post id',
  'billing/check': 'post orderId',
  'billing/verify': 'post razorpay_payment_id razorpay_order_id razorpay_signature',
  'billing/refund': 'post id',
  'admin/users': 'get',
  'admin/users/{id}': 'patch disabled',
  'admin/jobs': 'get',
  'admin/retry': 'post id',
}
export const spec = {
  openapi: '3.0.3',
  info: { title: 'FlowPilot', version: '1.0' },
  servers: [{ url: '/api' }],
  paths: Object.fromEntries(
    Object.entries(operations).map(([path, methods]) => [
      '/' + path,
      Object.fromEntries(
        methods.split('|').map((op) => {
          const [method, ...fields] = op.split(' ')
          const parameters = [...path.matchAll(/{(\w+)}/g)].map((m) => ({
            in: 'path',
            name: m[1],
            required: true,
            schema: { type: 'string' },
          }))
          const properties = Object.fromEntries(
            fields.map((name) => [
              name,
              {
                type:
                  name === 'minutes'
                    ? 'integer'
                    : ['disabled', 'paused'].includes(name)
                      ? 'boolean'
                      : 'string',
              },
            ]),
          )
          return [
            method,
            {
              parameters,
              tags: [path.split('/')[0]],
              ...(fields.length
                ? {
                    requestBody: {
                      content: { 'application/json': { schema: { type: 'object', properties } } },
                    },
                  }
                : {}),
              responses: {
                '200': { description: 'Success' },
                '201': { description: 'Created' },
                default: { description: 'JSON with message, code and requestId' },
              },
            },
          ]
        }),
      ),
    ]),
  ),
}
