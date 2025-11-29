FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY . .

# Expose gRPC port
EXPOSE 50051

# Start server
CMD ["npm", "start"]

