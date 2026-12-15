# Divisão de tarefas: Sistemas de Computação na Cloud

Atualizado a 27-11-2026 (o Orquestrador de Luís Pereira, com as três ações, está pronto para juntar, e o relatório está todo escrito como para entregar: ver as regras do relatório, no fim). Entrega final: **07-01-2027**.

## 1. Resumo

| Pessoa | Tarefa | Onde mexe | Capítulos do relatório final |
|---|---|---|---|
| **Luís Ribeiro** | **Refatorização + CI/CD:** Dockerfiles *multi-stage*, `/health/live` e `/health/ready` (com testes Jest e OpenAPI) e o `ci.yml`, e a ação **NetworkPolicies** do Orquestrador | `gateway/`, `services/auth`, `services/fleet`, `.github/workflows/` e `services/orchestrator/` | 4 e 7 |
| **Daniel Sousa** | **Helm Chart + Minikube:** o Chart completo (os dois MySQL, Ollama, Secrets gerados pelo Helm, HPA, ServiceAccount do Orquestrador) e o guia de instalação do Minikube, e a ação **LimitRange** do Orquestrador | `deploy/helm/orbi/` e o seu `README.md`, e `services/orchestrator/` | 5 e 8 |
| **Luís Pereira** | **Orquestrador:** o microsserviço de IA (pedido ao Ollama, *guardrails*, cliente do Kubernetes, rotas `/plan` e `/apply`) e as ações **escalar, HPA e mudar recursos**, com testes Jest, OpenAPI e Dockerfile | `services/orchestrator/` (pasta nova) e uma linha no gateway | 6 |

**Em grupo:** a publicação no AKS, no fim, com o Chart, com todos reunidos, e a Conclusão do relatório.

## 2. Tarefas de cada pessoa

### Luís Ribeiro (capítulos 4, 7 e 9)

- Refatorização *cloud-native* (`gateway/`, `services/auth` e `services/fleet`)
    - Dockerfiles com duas etapas (como o do Orquestrador)
    - Rotas `/health/live` e `/health/ready` (a *ready* verifica o MySQL na Autenticação e na Frota; no gateway, sempre 200), com testes Jest e OpenAPI (grupo "Saúde"), e os seus pedidos nas coleções do Postman
    - Chave privada da Autenticação lida do ficheiro que vem do Secret
- CI/CD (`.github/workflows/ci.yml`)
    - Testes Jest e `helm lint` em cada *push* e *pull request*, em paralelo
    - *Build* das imagens em cada *push* e *pull request*, e envio para o GHCR só na `main` e nas *tags* (SHA, *tag* Git e `latest`)
    - Tornar públicas as imagens no GHCR (uma vez por imagem, nas definições do pacote)
- Ação NetworkPolicies do Orquestrador
    - Só as duas do conjunto fixo, uma para cada MySQL: o `app: mysql-auth` só aceita ligações do `app: auth`, e o `app: mysql-fleet` só do `app: fleet`, na porta 3306
    - Testar no Minikube com o Calico (`--cni=calico`); sem ele, o Kubernetes aceita as NetworkPolicies mas não as aplica
- Integração e testes finais (capítulo 9): o `helm install` completo no Minikube, o teste de sistema e os testes com duas réplicas da Autenticação e da Frota
- Atualizar o relatório: capítulos 4 e 7, e o 9 em conjunto

### Daniel Sousa (capítulos 5 e 8)

- Helm Chart (`deploy/helm/orbi/`)
    - `values.yaml` com um ciclo sobre os componentes (réplicas, imagens, portas, recursos e ambiente)
    - Deployments, Services e ConfigMaps dos componentes (cada Deployment com um só *container* e a *readiness probe* no `/health/ready`), e o gateway num Service NodePort
    - Os dois MySQL (StatefulSets com volume e *probes* com o `mysqladmin ping`)
    - Secrets gerados pelo Helm (palavras-passe, chaves RSA e palavra-passe do administrador), mantidos com o `lookup` e que ficam depois do `helm uninstall`
    - Ollama com um volume para o modelo, e o seu Service, com recursos maiores do que os dos componentes (o modelo precisa de 2 a 3 GB de memória; os valores certos medem-se no Minikube)
    - HPA do gateway, com o nome `gateway` e só com a métrica do processador
    - ServiceAccount e permissões do Orquestrador, e as suas variáveis de ambiente
    - NOTES com o comando para ler a palavra-passe do administrador
    - Ficheiro de valores para o AKS
- Guia de instalação do Minikube no `README.md` do Chart
- Ação LimitRange do Orquestrador
    - Só os máximos de processador e de memória por *container*, nunca abaixo do mínimo da configuração do Orquestrador (`LIMIT_RANGE_MIN_CPU` e `LIMIT_RANGE_MIN_MEMORY`, que o Chart põe igual ao maior limite que dá a um *container*, incluindo o MySQL e o Ollama, e nunca abaixo do `MAX_CPU` e do `MAX_MEMORY`)
    - Usa as funções `parseCpu` e `parseMemory` do `utils/quantity-util.js`, que leem os valores de processador e de memória (ex: `500m`, `512Mi`), da ação "mudar recursos"
- Atualizar o relatório: capítulos 5 e 8

### Luís Pereira (capítulo 6)

- Instalar o Ollama, para correr um modelo de IA localmente
- Instalar o modelo de IA Qwen2.5 3B
- Criar o microsserviço Orquestrador (`services/orchestrator/`)
    - Criar o esqueleto do microsserviço
    - Excluir as rotas das *probes* da documentação do gateway
    - Ação escalar:
        - *Guardrails*
        - Manifesto
        - Ligação ao modelo de IA
        - Testar o modelo (`npm run try-model`)
        - Instalar o cliente oficial do Kubernetes (`@kubernetes/client-node`)
        - Cliente do Kubernetes
        - Rotas `/plan` e `/apply`
        - Documentação e testes (OpenAPI, Jest e coleção do Postman)
        - Testar no Minikube (Deployment de teste)
    - Ação HPA: ativar, alterar e desativar o escalamento automático (os mesmos passos)
    - Ação mudar recursos (os mesmos passos, mais a função que lê os valores de processador e de memória)
    - Passar a Daniel Sousa as variáveis de ambiente e as permissões da ServiceAccount
    - Rota `/api/orchestrator` no gateway (depois de Luís Ribeiro juntar o trabalho no gateway), e passar a coleção do Postman a usar o gateway
    - Testar no Minikube com o Chart (com a ServiceAccount)
- Atualizar o relatório: capítulo 6

## 3. Contrato entre as tarefas

Combinado antes de começar, para se poder trabalhar ao mesmo tempo. Quem precisar de mudar um destes pontos avisa os outros.

- **Imagens:** `ghcr.io/luispereira1999/orbi-<componente>` (`gateway`, `auth`, `fleet`, `orchestrator`), públicas.
- **Portas:** gateway 3000, Autenticação 3001, Frota 3002 e **Orquestrador 3005** (as portas 3003 e 3004 eram das Viagens e da Faturação).
- **Probes:** `GET /health/live` e `GET /health/ready`, na porta de cada componente.
- **Variáveis de ambiente:** os nomes que já estão no `docker-compose.yml`. No Orquestrador: `PORT`, `JWKS_URL`, `JWT_ISSUER`, `AUTH_TIMEOUT_MS`, `KUBERNETES_NAMESPACE`, `MAX_REPLICAS`, `OLLAMA_URL`, `OLLAMA_MODEL` e `OLLAMA_TIMEOUT_MS` (os valores de exemplo estão no `services/orchestrator/.env.example`). Na ação mudar recursos: `MAX_CPU` (`1`) e `MAX_MEMORY` (`1Gi`). No LimitRange: `LIMIT_RANGE_MIN_CPU` e `LIMIT_RANGE_MIN_MEMORY`, que Daniel Sousa põe iguais ao maior limite (`resources.limits`) que o Chart dá a um *container*, incluindo o MySQL e o Ollama, e nunca abaixo do `MAX_CPU` e do `MAX_MEMORY`. Todas no formato do Kubernetes (ex: `500m`, `1Gi`). Se outra ação precisar de variáveis, juntam-se quando estiver feita.
- **Rota no gateway:** as variáveis `ORCHESTRATOR_SERVICE_URL` e `ORCHESTRATOR_TIMEOUT_MS` (opcionais: sem a primeira, o gateway arranca sem a rota; o tempo tem de ser maior do que o `OLLAMA_TIMEOUT_MS`).
- **Permissões da ServiceAccount do Orquestrador** (no Chart, por Daniel Sousa): `get` e `patch` em Deployments (escalar e mudar recursos), `get`, `list`, `create` e `patch` em HorizontalPodAutoscalers, LimitRanges e NetworkPolicies, e `delete` em HorizontalPodAutoscalers (para desativar o escalamento automático), só no *namespace* `orbi`. Nunca `delete` noutros objetos nem acesso aos Secrets. Quem fizer cada ação confirma, ao testá-la, que estas chegam.
- **Nomes no Kubernetes:** *namespace* `orbi`. Os Deployments chamam-se como os componentes (`gateway`, `auth`, `fleet`, `orchestrator`), com o rótulo `app: <nome>`. Cada Deployment dos três componentes tem um só *container* (a ação mudar recursos lê o seu nome). Os StatefulSets dos MySQL chamam-se `mysql-auth` e `mysql-fleet`, com o mesmo rótulo, e as suas *probes* usam o `mysqladmin ping` (*exec*), para não dependerem da rede. O HPA do gateway chama-se `gateway`, como o Deployment, e só usa a métrica do processador (os HPA que o Orquestrador cria também têm o nome do componente).
- **Regras de rede (Luís Ribeiro):** o Orquestrador só aplica duas NetworkPolicies, uma para cada MySQL, que só aceita ligações do seu microsserviço (`app: auth` para o `mysql-auth`, `app: fleet` para o `mysql-fleet`) na porta 3306. Precisam do Minikube com `--cni=calico`.
- **Rota do Orquestrador:** prefixo `/api/orchestrator` no `gateway/config/routes-config.js` (feito por Luís Pereira), com mais tempo de espera do que os 10 s do `PROXY_TIMEOUT_MS`, porque o modelo pode demorar a responder.
- **Secrets (Daniel Sousa):** a palavra-passe do administrador também é gerada pelo Helm (as NOTES do Chart mostram o comando para a ler), e os Secrets ficam depois do `helm uninstall` (`helm.sh/resource-policy: keep`), como os volumes.

## 4. Regras para juntar o trabalho

- Cada pessoa trabalha num *branch* seu e junta por *pull request*.
- O `CLAUDE.md` só se atualiza no *merge*, por uma pessoa.
- **Ordem de junção:** o Orquestrador de Luís Pereira, com as suas três ações, junta-se primeiro, porque Luís Ribeiro e Daniel Sousa acrescentam ações por cima dele e mexem nos mesmos ficheiros. O resto do trabalho de Luís Ribeiro (*probes* e `ci.yml`) e de Daniel Sousa (Chart) não depende do Orquestrador e segue como estava. A tarefa do `helm lint` no `ci.yml` pode ficar desativada até o Chart existir.
- **As ações de Luís Ribeiro e de Daniel Sousa fazem-se uma de cada vez:** mexem nos mesmos ficheiros do Orquestrador, por isso, se forem feitas ao mesmo tempo, contam com conflitos no *merge*.
- Daniel Sousa pode começar já o Chart, com as imagens atuais construídas localmente.
- O Orquestrador testa-se com simulações (Jest) e, quando o Chart existir, no Minikube.
- Todos instalam o Minikube no seu computador para testar. O guia fica no `README.md` do Chart (Daniel Sousa). O Minikube precisa de pelo menos 6 GB de memória.
- Os testes Jest de todos os componentes, incluindo o Orquestrador, correm com `npm run test:unit` na raiz. A ação nova de cada pessoa leva os seus testes Jest e os seus pedidos na coleção do Postman do Orquestrador (`services/orchestrator/orchestrator-postman-collection.json`), como as três que já existem.

## 5. Regras do relatório

- **O relatório já está escrito como para entregar** (27-11-2026): o funcionamento no presente ("o Chart gera os Secrets") e o trabalho feito no passado ("os Dockerfiles passaram a ter duas etapas"), mesmo no que ainda não está feito. Cada capítulo continua a ser da pessoa da tabela do Resumo, que o ajusta ao que fizer de verdade.
- **O que ainda não existe está marcado:** por cima de cada frase sobre uma parte por fazer há um comentário `% [falta: …]`, que não aparece no PDF (ex: `% [falta: Helm Chart]`). Quando a parte estiver feita, confirma-se que a frase está certa, corrige-se se for preciso e apaga-se a marca.
- **Os valores que ainda não foram medidos aparecem no PDF como [a preencher]** (o tamanho das imagens no capítulo 4, a captura da *pipeline* no 7, o HTTPS e os custos do AKS no 8, e os resultados no Minikube no 9). Nunca se inventa um valor: mede-se e escreve-se.
- Antes da entrega, não pode ficar nenhum `% [falta:` nem `[a preencher]` nos ficheiros `.tex` (procurar nos `docs/latex/chapters/` e no Resumo).
- O relatório compila-se com `scripts\build-report-cloud.bat` (precisa do Docker Desktop ligado e do PDF fechado), que gera o `docs/relatorio-cloud.pdf`.
