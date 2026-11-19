# Imagem do microsserviço de Frota.
# Parte da imagem oficial do Node.js (a variante 'alpine' é a mais pequena).
FROM node:24-alpine

WORKDIR /app

# instalar primeiro os pacotes, só com o 'package.json' e o 'package-lock.json':
# assim o Docker reaproveita este passo enquanto os pacotes não mudarem, mesmo que o código mude
COPY package*.json ./
RUN npm ci --omit=dev

# copiar o código (o '.dockerignore' deixa de fora o '.env' e a pasta 'node_modules')
COPY . .

# correr com o utilizador 'node' (que já existe na imagem) em vez de 'root'
USER node

EXPOSE 3002

# atualizar a base de dados (cria as tabelas que faltam) e, se correr bem, iniciar a API
CMD ["sh", "-c", "node scripts/migrate.js && exec node index.js"]
