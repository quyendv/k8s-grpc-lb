const express = require('express');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');

const app = express();

// Environment variables
const PORT = process.env.PORT || 3000;
const GRPC_SERVICE_HOST = process.env.GRPC_SERVICE_HOST || 'grpc-service';
const GRPC_SERVICE_PORT = process.env.GRPC_SERVICE_PORT || 50051;
const GRPC_HEADLESS_SERVICE_HOST = process.env.GRPC_HEADLESS_SERVICE_HOST || 'grpc-service-headless';

// Load proto file
const PROTO_PATH = path.join(__dirname, 'proto', 'service.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
const infoProto = protoDescriptor.info;

// Simple gRPC client - connects to standard K8s service
const simpleClient = new infoProto.InfoService(
  `${GRPC_SERVICE_HOST}:${GRPC_SERVICE_PORT}`,
  grpc.credentials.createInsecure(),
);

// DNS load balanced gRPC client - connects to headless service with round_robin
const dnsLoadBalancedClient = new infoProto.InfoService(
  `dns:///${GRPC_HEADLESS_SERVICE_HOST}:${GRPC_SERVICE_PORT}`,
  grpc.credentials.createInsecure(),
  {
    'grpc.service_config': JSON.stringify({
      loadBalancingConfig: [{ round_robin: {} }],
    }),
  },
);

// Middleware
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'rest-api' });
});

// Call gRPC via standard K8s service
app.get('/api/service', (req, res) => {
  const request = { client_name: 'rest-api' };

  console.log(`[${new Date().toISOString()}] /api/service - Calling via K8s service`);

  simpleClient.GetInfo(request, (error, response) => {
    if (error) {
      console.error('gRPC error:', error);
      return res.status(500).json({
        error: 'Failed to call gRPC service',
        details: error.message,
      });
    }

    res.json({
      method: 'k8s-service',
      grpc_response: response,
    });
  });
});

// Call gRPC via headless service with DNS load balancing (RECOMMENDED)
app.get('/api/dns-lb', (req, res) => {
  const request = { client_name: 'rest-api' };

  console.log(`[${new Date().toISOString()}] /api/dns-lb - Calling via headless service`);

  dnsLoadBalancedClient.GetInfo(request, (error, response) => {
    if (error) {
      console.error('gRPC error:', error);
      return res.status(500).json({
        error: 'Failed to call gRPC service',
        details: error.message,
      });
    }

    res.json({
      method: 'dns-load-balanced',
      grpc_response: response,
    });
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'REST API Gateway',
    endpoints: {
      health: 'GET /health - Health check',
      service: 'GET /api/service - Call gRPC via K8s standard service',
      'dns-lb': 'GET /api/dns-lb - Call gRPC via headless service with round_robin (RECOMMENDED)',
    },
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`✓ REST API server started successfully`);
  console.log(`  Port: ${PORT}`);
  console.log(`  gRPC Service: ${GRPC_SERVICE_HOST}:${GRPC_SERVICE_PORT}`);
  console.log(`  gRPC Headless: dns:///${GRPC_HEADLESS_SERVICE_HOST}:${GRPC_SERVICE_PORT}`);
  console.log(`\nEndpoints:`);
  console.log(`  GET http://localhost:${PORT}/api/service  - K8s service`);
  console.log(`  GET http://localhost:${PORT}/api/dns-lb   - Headless + round_robin ⭐`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  process.exit(0);
});
