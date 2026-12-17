// Netlify runs this file for every /api/... request.
// serverless-http turns the Express app into a Netlify function.
const serverless = require('serverless-http');
const app = require('../../server');

const handler = serverless(app, {
  // Save the request body as plain text so server.js can read it.
  request(req, event) {
    if (event.body) {
      req.rawBodyText = event.isBase64Encoded
        ? Buffer.from(event.body, 'base64').toString('utf8')
        : event.body;
    }
  },
});

module.exports.handler = async (event, context) => {
  // Keep the URL as /api/... so the normal Express routes match.
  if (event.path && event.path.startsWith('/.netlify/functions/api')) {
    event.path = '/api' + event.path.slice('/.netlify/functions/api'.length);
  }
  context.callbackWaitsForEmptyEventLoop = false; // reuse the MongoDB connection
  return handler(event, context);
};
