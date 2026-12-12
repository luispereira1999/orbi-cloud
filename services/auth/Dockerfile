# Imagem do microsserviço de Autenticação e Utilizadores, em duas etapas:
# a primeira instala os pacotes e a segunda só leva os pacotes instalados e o código
# (o que fica para trás na primeira, como a cache do npm, não entra na imagem final).

# ---------- etapa 1: instalar os pacotes ----------
# parte da imagem oficial do Node.js (a variante 'alpine' é a mais pequena)
FROM node:24-alpine AS build

WORKDIR /app

# instalar primeiro os pacotes, só com o 'package.json' e o 'package-lock.json':
# assim o Docker reaproveita este passo enquanto os pacotes não mudarem, mesmo que o código mude
COPY package*.json ./
RUN npm ci --omit=dev


# ---------- etapa 2: a imagem final ----------
FROM node:24-alpine

WORKDIR /app

# trazer da primeira etapa só os pacotes instalados
COPY --from=build /app/node_modules ./node_modules

# copiar o código (o '.dockerignore' deixa de fora o '.env', as chaves, a pasta 'node_modules' e os testes)
COPY . .

# correr com o utilizador 'node' (que já existe na imagem) em vez de 'root'
USER node

EXPOSE 3001

# gerar as chaves (se ainda não existirem; no Kubernetes vêm de um Secret), atualizar a base de dados,
# criar o primeiro administrador (se não existir nenhum) e, se correr bem, iniciar a API
CMD ["sh", "-c", "node scripts/generate-keys.js && node scripts/migrate.js && node scripts/create-first-admin.js && exec node index.js"]
