FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Copy all project files
COPY . .

# Install Prisma client & generate
RUN npx prisma generate

# Expose your dev port
EXPOSE 4000

# Start dev server with hot-reload
CMD ["npm", "run", "dev"]