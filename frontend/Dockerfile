FROM node:20-alpine

WORKDIR /app

# Copy package JSON and install dependencies
COPY package*.json ./
RUN npm install --legacy-peer-deps

# Copy frontend code
COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
