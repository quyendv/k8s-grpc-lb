const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');
const os = require('os');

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

// Environment variables
const SERVICE_NAME = process.env.SERVICE_NAME || 'grpc-service';
const PORT = process.env.PORT || 50051;
const VERSION = process.env.VERSION || '1.0.0';
const HOSTNAME = os.hostname();

// Implement gRPC service
function getInfo(call, callback) {
  const clientName = call.request.client_name || 'anonymous';

  console.log(`[${new Date().toISOString()}] GetInfo called by: ${clientName}`);

  const response = {
    service_name: SERVICE_NAME,
    hostname: HOSTNAME,
    version: VERSION,
    timestamp: Date.now(),
    message: `Hello from ${SERVICE_NAME} running on ${HOSTNAME}`,
  };

  callback(null, response);
}

// Create and start server
function main() {
  const server = new grpc.Server();

  server.addService(infoProto.InfoService.service, {
    GetInfo: getInfo,
  });

  const bindAddress = `0.0.0.0:${PORT}`;
  server.bindAsync(bindAddress, grpc.ServerCredentials.createInsecure(), (error, port) => {
    if (error) {
      console.error('Failed to start server:', error);
      process.exit(1);
    }
    console.log(`✓ gRPC server started successfully`);
    console.log(`  Service: ${SERVICE_NAME}`);
    console.log(`  Hostname: ${HOSTNAME}`);
    console.log(`  Version: ${VERSION}`);
    console.log(`  Port: ${port}`);
    console.log(`  Address: ${bindAddress}`);
  });
}

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  process.exit(0);
});

main();
