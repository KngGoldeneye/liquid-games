# Runs the relay anywhere that runs containers (Fly.io, Koyeb, Cloud Run, a VPS ...). PORT is set by the host.
FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
