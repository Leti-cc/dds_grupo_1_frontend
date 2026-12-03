# Imagen del frontend de DonaTrack (servidor Express + Handlebars).
# Se construye y publica desde el compose del backend (DonaTrack/docker-compose.prod.yml), o a mano:
#   docker build -t <usuario-dockerhub>/donatrack-frontend:latest .
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Primero sólo las dependencias, para aprovechar la caché de capas.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

# Fotos que suben las entidades: se monta un volumen acá para que sobrevivan a recrear el contenedor.
# Se crea con el usuario "node" como dueño para que el volumen herede los permisos.
RUN mkdir -p uploads && chown -R node:node uploads
USER node

EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -q -O /dev/null "http://localhost:${PORT:-3000}/" || exit 1

CMD ["node", "server.js"]