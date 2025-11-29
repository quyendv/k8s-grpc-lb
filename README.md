# gRPC Load Balancer Demo on Kubernetes

A simple demo project demonstrating gRPC load balancing on Kubernetes with 2 microservices.

## Project Structure

```
k8s-grpc/
├── grpc-service/        # gRPC server service
├── rest-api/            # REST API service (calls gRPC)
├── k8s/                 # Kubernetes manifests
├── docker-compose.yml   # Docker Compose for local testing
└── README.md
```

## Services

### 1. gRPC Service

- Port: 50051
- gRPC server that displays service information from environment variables
- Method: `GetInfo()` returns service name, hostname, version

### 2. REST API Service

- Port: 3000
- **GET /api/service** - Call gRPC via K8s standard service
- **GET /api/dns-lb** - Call gRPC via headless service with round_robin ⭐ **RECOMMENDED**

## Quick Start

### Docker Compose (Local Testing)

```bash
# Start services
docker-compose up -d

# Test endpoints
curl http://localhost:3000/api/service
curl http://localhost:3000/api/dns-lb

# Stop services
docker-compose down
```

### Kubernetes (Production)

```bash
# Deploy all services
kubectl apply -f k8s/

# Scale gRPC service
kubectl scale deployment/grpc-service --replicas=5

# Port forward REST API
kubectl port-forward svc/rest-api 3000:3000

# Test endpoints (in another terminal)
curl http://localhost:3000/api/service
curl http://localhost:3000/api/dns-lb

# Test load balancing - call multiple times
for i in {1..20}; do
  curl -s http://localhost:3000/api/dns-lb | jq -r '.grpc_response.hostname'
done
# You should see requests distributed across all 5 pods
```

## gRPC Load Balancing

### The Problem

gRPC uses **HTTP/2** with **long-lived connections**. When a client connects, it sticks to ONE pod forever. Standard K8s services only load balance when creating NEW connections.

### The Solution: DNS Load Balancing

Use **headless service** with `dns:///` resolver:

1. **Headless Service** (ClusterIP: None) - Returns ALL pod IPs via DNS
2. **gRPC Client** configured with `dns:///` and `service_config` with round_robin
3. Client automatically distributes RPCs across all pods

```javascript
// DNS load balanced client
const client = new Service(
  'dns:///grpc-service-headless:50051', // dns:/// prefix is required
  credentials.createInsecure(),
  {
    'grpc.service_config': JSON.stringify({
      loadBalancingConfig: [{ round_robin: {} }],
    }),
  },
);
```

## Configuration

### Headless Service (Required)

```yaml
apiVersion: v1
kind: Service
metadata:
  name: grpc-service-headless
spec:
  clusterIP: None # This makes it headless - returns all pod IPs
  selector:
    app: grpc-service
  ports:
    - port: 50051
```

### Environment Variables

**gRPC Service:**

- `SERVICE_NAME` - Service name (default: "grpc-service")
- `PORT` - gRPC port (default: 50051)
- `VERSION` - Service version (default: "1.0.0")

**REST API Service:**

- `PORT` - HTTP port (default: 3000)
- `GRPC_SERVICE_HOST` - gRPC service host (default: "grpc-service")
- `GRPC_SERVICE_PORT` - gRPC service port (default: 50051)
- `GRPC_HEADLESS_SERVICE_HOST` - Headless service host (default: "grpc-service-headless")

## Local Development

### gRPC Service

```bash
cd grpc-service
npm install
npm run dev    # Development mode with nodemon
npm start      # Production mode
```

### REST API Service

```bash
cd rest-api
npm install
npm run dev    # Development mode with nodemon
npm start      # Production mode
```

## Monitoring

```bash
# View logs
kubectl logs -f deployment/grpc-service
kubectl logs -f deployment/rest-api

# View pods
kubectl get pods -l app=grpc-service -o wide

# Scale gRPC service
kubectl scale deployment/grpc-service --replicas=10

# Watch load distribution
for i in {1..50}; do
  curl -s http://localhost:3000/api/dns-lb | jq -r '.grpc_response.hostname'
done | sort | uniq -c
```

## Key Takeaways

1. ✅ **Headless service is required** for DNS load balancing (cannot be removed)
2. ✅ Use `dns:///` prefix with headless service name
3. ✅ Configure `grpc.service_config` with `loadBalancingConfig: [{ round_robin: {} }]`
4. ✅ `/api/dns-lb` is the recommended approach for production
5. ✅ Works automatically in Kubernetes (DNS returns multiple pod IPs)

## Why Headless Service?

**Standard Service:**

```bash
$ nslookup grpc-service
Address: 10.96.0.1   # Single VIP
```

**Headless Service:**

```bash
$ nslookup grpc-service-headless
Address: 10.244.0.5  # Pod 1 IP
Address: 10.244.0.6  # Pod 2 IP
Address: 10.244.0.7  # Pod 3 IP
```

gRPC client needs **all pod IPs** to create connection pool and distribute requests.

## Notes

- DNS load balancing works best in Kubernetes
- In Docker Compose, DNS resolution may only return 1 IP
- Proto file is shared between both services
- For production, use `/api/dns-lb` endpoint
- gRPC client automatically handles pod scaling up/down
