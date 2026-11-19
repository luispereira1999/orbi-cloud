# Imagem do microsserviço de Autenticação e Utilizadores.
# Parte da imagem oficial do Node.js (a variante 'alpine' é a mais pequena).
FROM node:24-alpine

WORKDIR /app

# instalar primeiro os pacotes, só com o 'package.json' e o 'package-lock.json':
# assim o Docker reaproveita este passo enquanto os pacotes não mudarem, mesmo que o código mude
COPY package*.json ./
RUN npm ci --omit=dev

# copiar o código (o '.dockerignore' deixa de fora o '.env', as chaves e a pasta 'node_modules')
COPY . .

# correr com o utilizador 'node' (que já existe na imagem) em vez de 'root'
USER node

EXPOSE 3001

# gerar as chaves (se ainda não existirem), atualizar a base de dados, criar o primeiro administrador (se não existir nenhum)
# e se correr bem, iniciar a API
CMD ["sh", "-c", "node scripts/generate-keys.js && node scripts/migrate.js && node scripts/create-first-admin.js && exec node index.js"]
