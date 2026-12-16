# Helm Chart da Orbi

Instala a Orbi inteira no Kubernetes com um só `helm install`: o gateway, a Autenticação, a Frota, o Orquestrador, os dois MySQL e o Ollama com o modelo de linguagem.

| Ficheiro | O que cria |
|---|---|
| `values.yaml` | Os valores de omissão (Minikube): imagens, portas, réplicas, recursos e variáveis de cada componente |
| `values-aks.yaml` | O que muda no AKS (usa-se com `-f`, por cima do `values.yaml`) |
| `templates/secrets.yaml` | O Secret `orbi-secrets`: palavras-passe dos MySQL, chave RSA dos tokens e palavra-passe do administrador, geradas na primeira instalação |
| `templates/mysql.yaml` | Para cada base de dados (`auth` e `fleet`): um StatefulSet com volume e um Service |
| `templates/components.yaml` | Para cada componente: um ConfigMap, um Service e um Deployment |
| `templates/hpa.yaml` | O HPA do gateway (escala pelo uso do processador) |
| `templates/ollama.yaml` | O Ollama: um volume para o modelo, um Service e um Deployment |
| `templates/orchestrator-rbac.yaml` | A ServiceAccount do Orquestrador e as suas permissões (Role e RoleBinding) |
| `templates/NOTES.txt` | O texto que aparece no fim do `helm install` |

## 1. Pré-requisitos

- Docker Desktop (ligado);
- Minikube, kubectl e Helm (no Windows: `winget install Kubernetes.minikube`, `winget install Kubernetes.kubectl` e `winget install Helm.Helm`);
- cerca de 8 GB de memória livres para o Minikube.

## 2. Arrancar o Minikube

Na primeira vez:

```powershell
minikube start --memory=6144 --cpus=4 --cni=calico
minikube addons enable metrics-server
```

- `--memory` e `--cpus`: o Ollama precisa de cerca de 3,3 GB com o modelo carregado e os dois MySQL de cerca de 450 MB cada;
- `--cni=calico`: sem o Calico, o Kubernetes aceita as NetworkPolicies mas não as aplica;
- `metrics-server`: mede o processador dos pods, para o HPA do gateway.

Nas vezes seguintes basta `minikube start` (os dados ficam guardados).

## 3. Imagens

Enquanto as imagens não estiverem no GHCR, constroem-se no computador e carregam-se no Minikube (na raiz do repositório):

```powershell
docker build -t ghcr.io/luispereira1999/orbi-gateway:latest gateway
docker build -t ghcr.io/luispereira1999/orbi-auth:latest services/auth
docker build -t ghcr.io/luispereira1999/orbi-fleet:latest services/fleet
docker build -t ghcr.io/luispereira1999/orbi-orchestrator:latest services/orchestrator
minikube image load ghcr.io/luispereira1999/orbi-gateway:latest ghcr.io/luispereira1999/orbi-auth:latest ghcr.io/luispereira1999/orbi-fleet:latest ghcr.io/luispereira1999/orbi-orchestrator:latest --overwrite=true
```

O `minikube image load` só funciona com o Minikube a correr. Para confirmar: `minikube image ls | Select-String orbi`.

## 4. Instalar

```powershell
helm install orbi deploy/helm/orbi --namespace orbi --create-namespace
```

Para ver os pods a arrancar (Ctrl+C para sair):

```powershell
kubectl get pods -n orbi --watch
```

Na primeira instalação, o Ollama descarrega o modelo (cerca de 1,9 GB) e só fica pronto (`1/1`) depois disso. A Autenticação e a Frota podem reiniciar uma ou duas vezes enquanto o MySQL arranca.

## 5. Usar

**Palavra-passe do administrador** (`admin@orbi.test`), gerada pelo Helm:

```powershell
[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String((kubectl get secret orbi-secrets -n orbi -o jsonpath="{.data.admin-password}")))
```

**Endereço do gateway** (o terminal tem de ficar aberto):

```powershell
minikube service gateway -n orbi --url
```

**Orquestrador:** enquanto a rota `/api/orchestrator` não existir no gateway, acede-se por um túnel (o terminal tem de ficar aberto), e o login faz-se na Autenticação por outro túnel:

```powershell
kubectl port-forward service/orchestrator 3005:3005 -n orbi
```

```powershell
kubectl port-forward service/auth 3001:3001 -n orbi
```

O primeiro pedido ao Orquestrador depois de o Ollama arrancar demora cerca de 70 a 90 s (o Ollama carrega o modelo e lê o *prompt* inteiro); os seguintes cerca de 8 s.

**Ver o estado:** `kubectl get pods -n orbi`, `kubectl top pods -n orbi`, `kubectl get hpa -n orbi`, ou `minikube dashboard` (escolher o *namespace* `orbi`).

## 6. Alterar a configuração

Depois de mudar o `values.yaml` ou um *template*:

```powershell
helm lint deploy/helm/orbi
helm upgrade orbi deploy/helm/orbi --namespace orbi
```

- Os pods de um componente trocam-se sozinhos quando a sua configuração muda (o molde tem o *hash* da configuração).
- Os Secrets não mudam no `upgrade`: o Chart lê os que já existem (`lookup`).
- O gateway não tem réplicas no Chart: quem as decide é o HPA.
- Depois de o Orquestrador alterar um objeto do Chart (as réplicas, os recursos ou o HPA de um componente), o `helm upgrade` falha com *conflict with "orbi-orchestrator-…"*: o Helm 4 usa o *server-side apply*, e o Kubernetes não deixa o Helm retomar um campo que outro gestor alterou sem o pedir. Com `--force-conflicts`, o Helm retoma os campos e repõe os valores do Chart (ex: a Frota volta a uma réplica):

  ```powershell
  helm upgrade orbi deploy/helm/orbi --namespace orbi --force-conflicts
  ```
- Depois de reconstruir uma imagem com a mesma etiqueta (`latest`), carrega-se outra vez e reinicia-se o componente: `kubectl rollout restart deployment/<componente> -n orbi`.
- Histórico e voltar atrás: `helm history orbi -n orbi` e `helm rollback orbi <revisão> -n orbi`.

## 7. Desinstalar e recomeçar

```powershell
helm uninstall orbi --namespace orbi
```

Ficam o Secret `orbi-secrets` e os volumes (dos MySQL e do Ollama), de propósito: o MySQL só lê a palavra-passe quando cria os dados, por isso, sem o Secret antigo, deixava de se conseguir ligar aos dados que ficaram. Uma nova instalação volta a usar os dois.

Para recomeçar do zero (**apaga os dados e o modelo descarregado**):

```powershell
helm uninstall orbi --namespace orbi
kubectl delete namespace orbi
```

O LimitRange criado pelo Orquestrador (`orbi-limits`) também fica depois do `uninstall`, porque não foi o Helm a criá-lo. Para o apagar: `kubectl delete limitrange orbi-limits -n orbi`.

## 8. AKS

```powershell
helm install orbi deploy/helm/orbi --namespace orbi --create-namespace -f deploy/helm/orbi/values-aks.yaml
```

No AKS, as imagens vêm do GHCR (públicas) e o gateway fica num Service `LoadBalancer`, com um endereço público (`kubectl get service gateway -n orbi`).

## 9. Problemas comuns

| Sintoma | Causa e solução |
|---|---|
| `minikube image ls` não mostra as imagens | O Minikube estava parado: `minikube start` e carregar outra vez |
| `helm history orbi` diz *release: not found* | Falta o *namespace*: `helm history orbi -n orbi` |
| O *dashboard* não mostra nada | Está no *namespace* `default`: escolher o `orbi` |
| O Orquestrador responde 504 no primeiro pedido | O Ollama ainda estava a carregar o modelo: repetir o pedido |
| A Autenticação ou a Frota em `CrashLoopBackOff` logo a seguir à instalação | O MySQL ainda não estava pronto: esperam e voltam a arrancar sozinhas |
