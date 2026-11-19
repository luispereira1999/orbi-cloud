# Divisão de tarefas: Sistemas de Computação na Cloud

Atualizado a 19-11-2026 (o sistema ficou só com a Autenticação e a Frota: sem Viagens, Faturação, RabbitMQ, Stripe nem Mapbox). Entregas: **especificação a 19-11-2026** e **entrega final a 07-01-2027**.

Os nomes das pessoas (A, B e C) são escolhidos pelo grupo.

## 1. Revisão da especificação (1.ª entrega, até 19-11-2026)

O texto da especificação já está escrito: resumo e capítulos 1 a 7. A revisão faz-se a ler o PDF, `docs/relatorio-cloud.pdf`, e não os ficheiros `.tex`.

Cada pessoa lê os capítulos da parte que vai implementar, para confirmar que o texto descreve o que vai fazer.

| Pessoa | O que rever | Páginas do PDF |
|---|---|---|
| **A** | Capítulo 4 (Refatorização Cloud-Native), capítulo 7 (CI/CD) e as Referências | 6 e 7, 11 e 12 |
| **B** | Capítulo 3 (Arquitetura, com a tabela 3.1 e a figura 3.1) e capítulo 5 (Helm Chart) | 4 e 5, 8 |
| **C** | Capa, resumo, capítulo 1 (Introdução), capítulo 2 (Enquadramento Teórico) e capítulo 6 (Módulo de IA) | capa, I, 1 a 3, 9 e 10 |

O que ver em cada capítulo:

- O texto descreve o que a pessoa vai implementar? Se a ideia mudou, é aqui que se corrige.
- Há erros, frases confusas ou coisas repetidas noutro capítulo?
- Segue as regras de estilo do relatório: sem travessões, aspas retas ("assim"), sem ponto e vírgula no texto corrido, estrangeirismos e nomes de produtos em itálico, e o futuro ("será feito"), porque é uma especificação.

As correções anotam-se com a página e o parágrafo e enviam-se a quem gere o relatório, que as aplica e volta a gerar o PDF.

## 2. Implementação (até 07-01-2027)

| Pessoa | Tarefa | Onde mexe | Capítulos do relatório final | Dificuldade |
|---|---|---|---|---|
| **A** | **Refatorização + CI/CD:** Dockerfiles *multi-stage*, `/health/live` e `/health/ready` (com testes Jest e OpenAPI) e o `ci.yml` | `gateway/`, `services/auth`, `services/fleet`, `.github/workflows/` | 4 e 7 | Fácil a média (1 a 2 dias) |
| **B** | **Helm Chart + Minikube:** o Chart completo (os dois MySQL, Ollama, Secrets gerados pelo Helm, HPA, ServiceAccount do Orquestrador) e o guia de instalação do Minikube | `deploy/helm/orbi/` e o seu `README.md` | 5 e 8 | Média a difícil (3 a 4 dias) |
| **C** | **Orquestrador:** o microsserviço de IA (pedido ao Ollama, ações, *guardrails*, cliente do Kubernetes), com testes Jest, OpenAPI e Dockerfile | `services/orchestrator/` (pasta nova) e uma linha no gateway | 6 | Difícil (4 a 6 dias) |

**Sugerido para equilibrar:** quando acabar a sua parte, a **Pessoa A** fica também com:

- a integração e os testes finais: o `helm install` completo no Minikube, o teste de sistema e os testes com duas réplicas da Autenticação e da Frota (capítulo 9);
- a publicação no AKS, no fim, com o Chart.

### Partes mais difíceis de cada tarefa

- **A:** a publicação das imagens no GHCR no `ci.yml` (etiquetas pelo SHA e pela *tag*, permissões do *token*), que só se testa enviando para o GitHub. O *build* das imagens corre em todos os *push* e *pull request*, mas o envio só na `main` e nas *tags*.
- **B:** as palavras-passe e a chave RSA geradas pelo Helm e mantidas no `helm upgrade` (com o `lookup`), e o Ollama com o modelo descarregado no primeiro arranque.
- **C:** pôr um modelo pequeno (Qwen2.5 3B) a interpretar bem as instruções em português e a responder sempre em JSON. É o maior risco do trabalho. Também o cliente do Kubernetes (*dry-run*, permissões, autenticação dentro do *cluster*).

### Contrato entre as tarefas

Combinado antes de começar, para se poder trabalhar ao mesmo tempo. Quem precisar de mudar um destes pontos avisa os outros.

- **Imagens:** `ghcr.io/luispereira1999/orbi-<componente>` (`gateway`, `auth`, `fleet`, `orchestrator`), públicas.
- **Portas:** gateway 3000, Autenticação 3001, Frota 3002 e **Orquestrador 3005** (as portas 3003 e 3004 eram das Viagens e da Faturação).
- **Probes:** `GET /health/live` e `GET /health/ready`, na porta de cada componente.
- **Variáveis de ambiente:** os nomes que já estão no `docker-compose.yml`. No Orquestrador, `OLLAMA_URL`, `OLLAMA_MODEL`, `JWKS_URL`, `JWT_ISSUER` e os limites dos *guardrails* (a C define os nomes e passa-os à B). Entre eles, o mínimo de CPU e de memória de um LimitRange, que a B põe igual ao maior limite (`resources.limits`) que o Chart dá a um *container*, incluindo o MySQL e o Ollama.
- **Nomes no Kubernetes:** *namespace* `orbi`. Os Deployments chamam-se como os componentes (`gateway`, `auth`, `fleet`, `orchestrator`), com o rótulo `app: <nome>`. Os StatefulSets dos MySQL chamam-se `mysql-auth` e `mysql-fleet`, com o mesmo rótulo, e as suas *probes* usam o `mysqladmin ping` (*exec*), para não dependerem da rede.
- **Regras de rede (C):** o Orquestrador só aplica duas NetworkPolicies, uma para cada MySQL, que só aceita ligações do seu microsserviço (`app: auth` para o `mysql-auth`, `app: fleet` para o `mysql-fleet`) na porta 3306. Precisam do Minikube com `--cni=calico`.
- **Rota do Orquestrador:** prefixo `/api/orchestrator` no `gateway/config/routes-config.js` (feito pela C), com mais tempo de espera do que os 10 s do `PROXY_TIMEOUT_MS`, porque o modelo pode demorar a responder.
- **Secrets (B):** a palavra-passe do administrador também é gerada pelo Helm (as NOTES do Chart mostram o comando para a ler), e os Secrets ficam depois do `helm uninstall` (`helm.sh/resource-policy: keep`), como os volumes.

### Regras para juntar o trabalho

- Cada pessoa trabalha num *branch* seu e junta por *pull request*.
- O `CLAUDE.md` só se atualiza no *merge*, por uma pessoa.
- **Ordem de junção:** A, depois B, depois C. A tarefa do `helm lint` no `ci.yml` pode ficar desativada até o Chart (B) existir.
- A B pode começar já, com as imagens atuais construídas localmente.
- A C testa com simulações (Jest) e, quando o Chart existir, no Minikube.

### Minikube

Todos instalam o Minikube no seu computador para testar. O guia fica no `README.md` do Chart (B).

## 3. Relatório final (até 07-01-2027)

Cada pessoa escreve a parte do relatório que corresponde à sua tarefa (coluna "Capítulos do relatório final"), passando o texto da especificação ao passado. No fim, o grupo escreve em conjunto os capítulos 8 (Instalação e Execução no Minikube) e 9 (Testes e Resultados) e a Conclusão, que estão comentados no `main.tex`.
